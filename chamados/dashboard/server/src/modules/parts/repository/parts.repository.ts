import { Inject, Injectable } from '@nestjs/common';
import {
  type MovementListQuery,
  type PartListQuery,
} from '@template/shared/schemas/part.schema';
import { type TicketStockLink } from '@template/shared/schemas/ticket-stock-item.schema';
import { and, asc, count, desc, eq, gt, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';

import { archivedCondition, archiveValues } from '../../../lib/db/archive.util';
import { runMaybe, runQuery } from '../../../lib/db/db-error.util';
import { DB } from '../../../lib/db/db.token';
import { ticketStockLinksOf } from '../../../lib/db/ticket-stock-link.util';
import { type Database, type DatabaseExecutor } from '../../../lib/db/db.type';
import { computers } from '../../../lib/db/schema/computers.schema';
import { disposalItems } from '../../../lib/db/schema/disposal-items.schema';
import { partCategories } from '../../../lib/db/schema/part-categories.schema';
import {
  partMovements,
  type PartMovementInsert,
  type PartMovementRow,
} from '../../../lib/db/schema/part-movements.schema';
import { parts, type PartInsert, type PartRow } from '../../../lib/db/schema/parts.schema';
import { computerDepartmentNameSql } from '../../../lib/db/reference-names.util';

export type PartPage = { rows: PartRow[]; total: number };

/** A movimentação com a peça e a máquina dela, do jeito que a tela precisa ler. */
export type MovementWithRefs = {
  movement: PartMovementRow;
  part: { id: number; name: string; condition: string } | null;
  computer: {
    id: number;
    name: string;
    displayName: string | null;
    department: string | null;
  } | null;
};

export type MovementPage = { rows: MovementWithRefs[]; total: number };

const partColumns = { id: parts.id, name: parts.name, condition: parts.condition };

/* Função, e não objeto: o nome do departamento vem da última lista do RH, lida na hora da consulta. */
function computerColumns() {
  return {
    id: computers.id,
    name: computers.name,
    displayName: computers.displayName,
    department: computerDepartmentNameSql(),
  };
}

/**
 * O repository não tem regra: traduz filtro em consulta e devolve linha. Toda decisão — quem
 * pode, se a saída cabe no estoque, o que carimbar — vive no service.
 *
 * Os métodos de escrita recebem um `DatabaseExecutor`, e não usam `this.db` direto: é o que
 * permite ao service chamá-los DENTRO de uma transação. Uma movimentação e o saldo da peça
 * precisam entrar juntos ou não entrar — gravar um sem o outro deixaria a prateleira
 * discordando do próprio extrato.
 */
@Injectable()
export class PartsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /**
   * Une categorias cadastradas, categorias já usadas em peças/descartes e os nomes dos próprios
   * itens do depósito (assim um item como "Monitor 75HZ FHD" vira opção de categoria).
   */
  async listCategoryNames(): Promise<string[]> {
    const rows = await runQuery(
      this.db
        .select({ name: partCategories.name })
        .from(partCategories)
        .union(this.db.select({ name: parts.category }).from(parts))
        .union(this.db.select({ name: parts.name }).from(parts))
        .union(this.db.select({ name: disposalItems.category }).from(disposalItems))
        .orderBy(sql`1`),
      'listar categorias do depósito',
    );

    return rows.map((row) => row.name);
  }

  async insertCategory(name: string, createdBy: string): Promise<void> {
    await runQuery(
      this.db.insert(partCategories).values({ name, createdBy }).onConflictDoNothing(),
      'cadastrar categoria do depósito',
    );
  }

  async list(query: PartListQuery): Promise<PartPage> {
    const where = buildPartWhere(query);
    const offset = (query.page - 1) * query.pageSize;

    const [rows, [counted]] = await Promise.all([
      runQuery(
        this.db
          .select()
          .from(parts)
          .where(where)
          /* Por categoria e depois por nome: quem abre o depósito procura "os SSDs", não a
             peça cadastrada mais recentemente. */
          .orderBy(asc(parts.category), asc(parts.name))
          .limit(query.pageSize)
          .offset(offset),
        'listar peças',
      ),
      runQuery(this.db.select({ total: count() }).from(parts).where(where), 'contar peças'),
    ]);

    return { rows, total: counted?.total ?? rows.length };
  }

  async findById(id: number, executor: DatabaseExecutor = this.db): Promise<PartRow | null> {
    return runMaybe(executor.select().from(parts).where(eq(parts.id, id)).limit(1), 'ler peça');
  }

  /**
   * A peça, TRAVADA até o fim da transação.
   *
   * Sem o `for update`, duas saídas simultâneas leriam o mesmo saldo 1, as duas passariam na
   * conferência e o estoque terminaria em -1 — o clássico. Com a trava, a segunda espera a
   * primeira terminar e lê o saldo já atualizado.
   */
  async findByIdForUpdate(id: number, executor: DatabaseExecutor): Promise<PartRow | null> {
    return runMaybe(
      executor.select().from(parts).where(eq(parts.id, id)).limit(1).for('update'),
      'ler peça para movimentar',
    );
  }

  async insert(values: PartInsert, executor: DatabaseExecutor = this.db): Promise<PartRow> {
    const [row] = await runQuery(
      executor.insert(parts).values(values).returning(),
      'cadastrar peça',
    );

    return row as PartRow;
  }

  async update(
    id: number,
    values: Partial<PartInsert>,
    executor: DatabaseExecutor = this.db,
  ): Promise<PartRow> {
    const [row] = await runQuery(
      executor.update(parts).set(values).where(eq(parts.id, id)).returning(),
      'salvar peça',
    );

    return row as PartRow;
  }

  async listMovements(query: MovementListQuery): Promise<MovementPage> {
    const where = buildMovementWhere(query);
    const offset = (query.page - 1) * query.pageSize;

    const [rows, [counted]] = await Promise.all([
      runQuery(
        this.db
          .select({ movement: partMovements, part: partColumns, computer: computerColumns() })
          .from(partMovements)
          .leftJoin(parts, eq(partMovements.partId, parts.id))
          .leftJoin(computers, eq(partMovements.computerId, computers.id))
          .where(where)
          .orderBy(desc(partMovements.createdAt), desc(partMovements.id))
          .limit(query.pageSize)
          .offset(offset),
        'listar movimentações',
      ),
      runQuery(
        this.db
          .select({ total: count() })
          .from(partMovements)
          .leftJoin(parts, eq(partMovements.partId, parts.id))
          .leftJoin(computers, eq(partMovements.computerId, computers.id))
          .where(where),
        'contar movimentações',
      ),
    ]);

    return { rows, total: counted?.total ?? rows.length };
  }

  async findMovementById(
    id: number,
    executor: DatabaseExecutor = this.db,
  ): Promise<MovementWithRefs | null> {
    return runMaybe(
      executor
        .select({ movement: partMovements, part: partColumns, computer: computerColumns() })
        .from(partMovements)
        .leftJoin(parts, eq(partMovements.partId, parts.id))
        .leftJoin(computers, eq(partMovements.computerId, computers.id))
        .where(eq(partMovements.id, id))
        .limit(1),
      'ler movimentação',
    );
  }

  async insertMovement(values: PartMovementInsert, executor: DatabaseExecutor): Promise<number> {
    const [row] = await runQuery(
      executor.insert(partMovements).values(values).returning({ id: partMovements.id }),
      'registrar movimentação',
    );

    return (row as { id: number }).id;
  }

  async updateMovement(
    id: number,
    values: Partial<PartMovementInsert>,
    executor: DatabaseExecutor = this.db,
  ): Promise<void> {
    await runQuery(
      executor.update(partMovements).set(values).where(eq(partMovements.id, id)),
      'salvar movimentação',
    );
  }

  /** Estorna (arquiva) ou desfaz o estorno. A linha nunca sai do banco. */
  async setMovementArchived(
    id: number,
    archived: boolean,
    actorId: string | null,
    executor: DatabaseExecutor,
  ): Promise<void> {
    await runQuery(
      executor
        .update(partMovements)
        .set(archiveValues(archived, actorId))
        .where(eq(partMovements.id, id)),
      archived ? 'estornar movimentação' : 'desfazer o estorno da movimentação',
    );
  }

  /** O extrato de uma peça em ordem cronológica — é assim que o saldo é refeito. As linhas
   *  estornadas (arquivadas) não contam. */
  async listMovementsOfPart(
    partId: number,
    executor: DatabaseExecutor,
  ): Promise<PartMovementRow[]> {
    return runQuery(
      executor
        .select()
        .from(partMovements)
        .where(and(eq(partMovements.partId, partId), isNull(partMovements.archivedAt)))
        .orderBy(asc(partMovements.createdAt), asc(partMovements.id)),
      'ler o extrato da peça',
    );
  }

  /** Abre a transação. Movimentação e saldo entram juntos, ou não entram. */
  /** Os chamados abertos que prendem estes itens — o selo "no chamado CH-…" da tela. */
  async ticketLinksOf(ids: readonly number[]): Promise<Map<number, TicketStockLink[]>> {
    return ticketStockLinksOf(this.db, 'parts', ids);
  }

  async transaction<T>(run: (executor: DatabaseExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => run(tx));
  }
}

/**
 * A busca cobre o que a pessoa lembra: a descrição da peça.
 *
 * `ilike` é o `like` que ignora maiúscula e minúscula no Postgres. Acento continua contando:
 * busca sem acento é trabalho para quando alguém pedir.
 */
function buildPartWhere(query: PartListQuery): SQL | undefined {
  const filters: (SQL | undefined)[] = [];

  if (query.category) filters.push(eq(parts.category, query.category));
  if (query.condition) filters.push(eq(parts.condition, query.condition));
  if (query.inStockOnly) filters.push(gt(parts.balance, 0));
  if (query.outOfStockOnly) filters.push(eq(parts.balance, 0));

  const search = query.search?.trim();
  if (search) filters.push(or(ilike(parts.name, `%${search}%`)));

  return and(...filters.filter((filter): filter is SQL => filter !== undefined));
}

function buildMovementWhere(query: MovementListQuery): SQL | undefined {
  const filters: (SQL | undefined)[] = [archivedCondition(partMovements.archivedAt, query.archived)];

  if (query.partId) filters.push(eq(partMovements.partId, query.partId));
  if (query.computerId) filters.push(eq(partMovements.computerId, query.computerId));
  if (query.type) filters.push(eq(partMovements.type, query.type));

  return and(...filters.filter((filter): filter is SQL => filter !== undefined));
}
