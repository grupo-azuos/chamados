import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import {
  balanceAfter,
  fitsInStock,
  PART_CATEGORIES,
  partCategoryLabel,
} from '@template/shared/domain/part-catalog.util';
import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
import { type Paginated } from '@template/shared/schemas/pagination.schema';
import {
  type CreateMovementInput,
  type CreatePartInput,
  type MovementListQuery,
  type Part,
  type PartCategoryOption,
  type PartListQuery,
  type PartMovement,
  type UpdateMovementInput,
  type UpdatePartInput,
} from '@template/shared/schemas/part.schema';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type DatabaseExecutor } from '../../../lib/db/db.type';
import { type PartRow } from '../../../lib/db/schema/parts.schema';
import {
  assertCanCreate,
  assertCanModifyRecord,
  assertCanRead,
} from '../../../lib/policy/policy-assert.util';
import {
  toMovement,
  toMovementUpdate,
  toPart,
  toPartInsert,
  toPartUpdate,
} from '../mapper/parts.mapper';
import { PartsRepository } from '../repository/parts.repository';

const PART_NOT_FOUND = 'Peça não encontrada. Ela pode ter sido excluída — recarregue a lista.';

const MOVEMENT_NOT_FOUND = 'Movimentação não encontrada. Recarregue a lista.';

const NEGATIVE_AFTER_RESTORE =
  'Desfazer este estorno deixaria o saldo da peça negativo. Registre a entrada que falta antes.';

/**
 * O ÚNICO caminho de escrita do depósito.
 *
 * A regra central está toda aqui: **o saldo de uma peça é o resultado do extrato dela**. No
 * sistema antigo essa conta vivia num gatilho do banco, onde ninguém a lia junto com o resto
 * do código e não havia como testá-la sem um banco de pé.
 *
 * Toda movimentação acontece DENTRO de uma transação, com a peça travada: a linha do extrato
 * e o saldo entram juntos ou não entram, e duas pessoas movimentando a mesma peça ao mesmo
 * tempo não conseguem ler o mesmo saldo antigo.
 */
@Injectable()
export class PartsService {
  constructor(private readonly repository: PartsRepository) {}

  async list(user: RequestUser, query: PartListQuery): Promise<Paginated<Part>> {
    assertCanRead(user.role, 'o depósito');

    const page = await this.repository.list(query);
    const links = await this.repository.ticketLinksOf(page.rows.map((row) => row.id));

    return {
      items: page.rows.map((row) => toPart(row, links.get(row.id))),
      total: page.total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** Categorias disponíveis: padrões, cadastradas no combobox e nomes dos itens do depósito. */
  async categoryOptions(user: RequestUser): Promise<PartCategoryOption[]> {
    assertCanRead(user.role, 'o depósito');

    return mergeCategoryOptions(await this.repository.listCategoryNames());
  }

  async registerCategory(user: RequestUser, rawName: string): Promise<PartCategoryOption> {
    assertCanCreate(user.role, 'categorias do depósito');

    return this.ensureCategory(user, rawName);
  }

  private async ensureCategory(user: RequestUser, rawName: string): Promise<PartCategoryOption> {
    const name = rawName.trim().replace(/\s+/g, ' ');
    const existing = findCategoryMatch(await this.categoryOptions(user), name);
    if (existing) return existing;

    await this.repository.insertCategory(name, user.email);

    return { value: name, label: partCategoryLabel(name) };
  }

  async findById(user: RequestUser, id: number): Promise<Part> {
    assertCanRead(user.role, 'o depósito');

    const links = await this.repository.ticketLinksOf([id]);

    return toPart(await this.requirePart(id), links.get(id));
  }

  /**
   * Cadastra a peça e, se veio quantidade, já registra a primeira ENTRADA.
   *
   * As duas coisas na mesma transação: uma peça que nasce com saldo mas sem a linha que o
   * explica é exatamente o número que ninguém consegue conferir depois.
   */
  async create(user: RequestUser, input: CreatePartInput): Promise<Part> {
    assertCanCreate(user.role, 'peças no depósito');

    const category = (await this.ensureCategory(user, input.category)).value;
    const quantity = Number(input.initialQuantity ?? 0);

    return this.repository.transaction(async (executor) => {
      const created = await this.repository.insert(
        toPartInsert({ ...input, category }, user.email),
        executor,
      );
      if (!quantity) return toPart(created);

      await this.repository.insertMovement(
        {
          partId: created.id,
          type: 'in',
          quantity,
          balanceAfter: quantity,
          handledBy: null,
          note: 'Quantidade informada no cadastro da peça.',
          createdBy: user.email,
        },
        executor,
      );

      return toPart(await this.repository.update(created.id, { balance: quantity }, executor));
    });
  }

  async update(user: RequestUser, id: number, input: UpdatePartInput): Promise<Part> {
    assertCanRead(user.role, 'o depósito');

    const current = await this.requirePart(id);
    assertCanModifyRecord(user.role, user.email, current.createdBy, 'Esta peça');

    const category =
      input.category === undefined
        ? undefined
        : (await this.ensureCategory(user, input.category)).value;

    return toPart(
      await this.repository.update(
        id,
        toPartUpdate({ ...input, ...(category ? { category } : {}) }, user.email),
      ),
    );
  }

  async movements(
    user: RequestUser,
    query: MovementListQuery,
  ): Promise<Paginated<PartMovement>> {
    assertCanRead(user.role, 'o depósito');

    const page = await this.repository.listMovements(query);

    return {
      items: page.rows.map(toMovement),
      total: page.total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /**
   * Registra uma entrada ou uma saída e move o saldo junto.
   *
   * A saída é conferida contra o que existe na prateleira. O sistema antigo prendia o saldo
   * em zero e seguia em frente: tirar 5 de um estoque de 2 deixava zero, sem avisar ninguém,
   * e a diferença só aparecia quando alguém ia buscar a peça e não achava.
   */
  async createMovement(
    user: RequestUser,
    partId: number,
    input: CreateMovementInput,
  ): Promise<PartMovement> {
    assertCanCreate(user.role, 'movimentações no depósito');

    const quantity = Number(input.quantity);

    const movementId = await this.repository.transaction(async (executor) => {
      const part = await this.repository.findByIdForUpdate(partId, executor);
      if (!part) throw new NotFoundException(PART_NOT_FOUND);

      if (!fitsInStock(part.balance, input.type, quantity)) {
        throw new UnprocessableEntityException(stockMessage(part, quantity));
      }

      const balance = balanceAfter(part.balance, input.type, quantity);

      const id = await this.repository.insertMovement(
        {
          partId,
          type: input.type,
          quantity,
          balanceAfter: balance,
          computerId: input.computerId ?? null,
          handledBy: input.handledBy ?? null,
          note: input.note ?? null,
          createdBy: user.email,
        },
        executor,
      );

      await this.repository.update(partId, { balance }, executor);

      return id;
    });

    return toMovement(await this.requireMovement(movementId));
  }

  /** Corrige quem pegou e a observação. Quantidade e tipo não se corrigem — ver o contrato. */
  async updateMovement(
    user: RequestUser,
    id: number,
    input: UpdateMovementInput,
  ): Promise<PartMovement> {
    assertCanRead(user.role, 'o depósito');

    const current = await this.requireMovement(id);
    assertCanModifyRecord(
      user.role,
      user.email,
      current.movement.createdBy,
      'Esta movimentação',
    );

    await this.repository.updateMovement(id, toMovementUpdate(input, user.email));

    return toMovement(await this.requireMovement(id));
  }

  /**
   * Estorna uma movimentação lançada errada e DESFAZ o efeito dela no saldo. A linha não sai do
   * banco: é arquivada, sai do extrato e volta pelo "Desfazer".
   *
   * O extrato inteiro da peça é refeito depois: as linhas seguintes tinham no `balanceAfter`
   * um saldo que contava com a linha estornada, e deixá-las como estavam faria o extrato
   * mostrar uma sequência que não fecha — o tipo de detalhe que destrói a confiança no
   * número todo.
   */
  async removeMovement(user: RequestUser, id: number): Promise<void> {
    assertCanRead(user.role, 'o depósito');

    const current = await this.requireMovement(id);
    assertCanModifyRecord(
      user.role,
      user.email,
      current.movement.createdBy,
      'Esta movimentação',
    );
    /* Movimento de chamado se desfaz pelo chamado: apagá-lo aqui deixaria o chamado dizendo
       que a peça saiu e o depósito dizendo que não. */
    if (current.movement.ticketId !== null) {
      throw new UnprocessableEntityException(ticketMovementMessage(current.movement.ticketId));
    }

    const partId = current.movement.partId;

    await this.repository.transaction(async (executor) => {
      await this.repository.findByIdForUpdate(partId, executor);
      await this.repository.setMovementArchived(id, true, user.id, executor);
      await this.recalculate(partId, executor);
    });
  }

  /**
   * Desfaz o estorno: a linha volta ao extrato e o saldo é refeito. Se a volta deixar o saldo
   * negativo em algum ponto (uma saída que já não cabe), recusa — a transação desfaz tudo.
   */
  async restoreMovement(user: RequestUser, id: number): Promise<PartMovement> {
    assertCanRead(user.role, 'o depósito');

    const current = await this.requireMovement(id);
    assertCanModifyRecord(
      user.role,
      user.email,
      current.movement.createdBy,
      'Esta movimentação',
    );

    const partId = current.movement.partId;

    await this.repository.transaction(async (executor) => {
      await this.repository.findByIdForUpdate(partId, executor);
      await this.repository.setMovementArchived(id, false, null, executor);
      await this.recalculate(partId, executor);
    });

    return toMovement(await this.requireMovement(id));
  }

  /** Refaz o extrato de uma peça do zero e grava o saldo final. */
  private async recalculate(partId: number, executor: DatabaseExecutor): Promise<void> {
    const movements = await this.repository.listMovementsOfPart(partId, executor);

    let balance = 0;

    for (const movement of movements) {
      balance = balanceAfter(balance, movement.type, movement.quantity);
      if (balance < 0) throw new UnprocessableEntityException(NEGATIVE_AFTER_RESTORE);

      /* Só grava a linha que mudou: reescrever o extrato inteiro a cada exclusão encheria o
         histórico de alterações que não alteraram nada. */
      if (movement.balanceAfter !== balance) {
        await this.repository.updateMovement(movement.id, { balanceAfter: balance }, executor);
      }
    }

    await this.repository.update(partId, { balance }, executor);
  }

  private async requirePart(id: number): Promise<PartRow> {
    const row = await this.repository.findById(id);
    if (!row) throw new NotFoundException(PART_NOT_FOUND);

    return row;
  }

  private async requireMovement(id: number) {
    const row = await this.repository.findMovementById(id);
    if (!row) throw new NotFoundException(MOVEMENT_NOT_FOUND);

    return row;
  }
}

/**
 * A recusa diz o número, não só "não dá".
 *
 * Quem lê precisa saber se faltou uma ou faltaram dez para decidir o que fazer: registrar a
 * entrada que alguém esqueceu, ou procurar a peça em outro lugar.
 */
function stockMessage(part: PartRow, quantity: number): string {
  if (part.balance === 0) {
    return `Não há ${part.name} no depósito. Registre uma entrada antes de dar saída.`;
  }

  return `Só há ${part.balance} de ${part.name} no depósito, e a saída é de ${quantity}. Confira a prateleira e registre a entrada que faltou.`;
}

/** Por que um movimento de chamado não se apaga pelo Depósito, e onde desfazê-lo. */
export function ticketMovementMessage(ticketId: number): string {
  return `Este movimento é do chamado ${formatTicketProtocol(ticketId)}. Para desfazê-lo, reabra o chamado e tire o item por lá.`;
}

function mergeCategoryOptions(names: readonly string[]): PartCategoryOption[] {
  const byLabel = new Map<string, PartCategoryOption>();
  for (const key of PART_CATEGORIES) {
    const label = partCategoryLabel(key);
    byLabel.set(label.toLocaleLowerCase('pt-BR'), { value: key, label });
  }
  for (const raw of names) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const label = partCategoryLabel(trimmed);
    const key = label.toLocaleLowerCase('pt-BR');
    if (!byLabel.has(key)) byLabel.set(key, { value: trimmed, label });
  }

  return [...byLabel.values()].sort((left, right) =>
    left.label.localeCompare(right.label, 'pt-BR'),
  );
}

function findCategoryMatch(
  options: readonly PartCategoryOption[],
  name: string,
): PartCategoryOption | undefined {
  const wanted = name.toLocaleLowerCase('pt-BR');

  return options.find(
    (option) =>
      option.value.toLocaleLowerCase('pt-BR') === wanted ||
      option.label.toLocaleLowerCase('pt-BR') === wanted,
  );
}
