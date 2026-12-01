import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { disposalTypeLabel, type DisposalOrigin } from '@template/shared/domain/disposal.util';
import {
  type DisposalEntry,
  type DisposalListQuery,
  type DisposalReasonOption,
  type ParsedCreateDisposalInput,
  type ParsedUpdateManualDisposalInput,
} from '@template/shared/schemas/disposal.schema';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import {
  assertCanCreate,
  assertCanModifyRecord,
  assertCanRead,
} from '../../../lib/policy/policy-assert.util';
import { ComputersService } from '../../computers/service/computers.service';
import { ticketMovementMessage } from '../../parts/service/parts.service';
import {
  computerToDisposalEntry,
  manualItemToDisposalEntry,
  matchesDisposalQuery,
  partMovementToDisposalEntry,
} from '../mapper/disposals.mapper';
import { DisposalsRepository } from '../repository/disposals.repository';

const DISPOSAL_NOT_FOUND = 'Descarte não encontrado. Recarregue a lista.';
const TICKET_NOT_FOUND = 'Chamado vinculado não encontrado. Confira o número e tente de novo.';
const COMPUTER_NOT_FOUND = 'Computador vinculado não encontrado. Recarregue a lista.';
const PART_NOT_FOUND = 'Peça vinculada não encontrada no estoque. Recarregue a lista.';

/**
 * O DESCARTE da Infraestrutura: reúne máquinas, peças baixadas do estoque (direto ou por chamado)
 * e itens livres, com motivos cadastráveis e vínculo opcional a chamado, máquina e estoque.
 */
@Injectable()
export class DisposalsService {
  constructor(
    private readonly repository: DisposalsRepository,
    private readonly computers: ComputersService,
  ) {}

  /** Motivos de descarte cadastrados no combobox + já utilizados em descartes anteriores. */
  async reasonOptions(user: RequestUser): Promise<DisposalReasonOption[]> {
    assertCanRead(user.role, 'o descarte');

    return mergeReasonOptions(await this.repository.listReasonNames());
  }

  async registerReason(user: RequestUser, rawName: string): Promise<DisposalReasonOption> {
    assertCanCreate(user.role, 'motivos de descarte');

    return this.ensureReason(user, rawName);
  }

  async list(user: RequestUser, query: Partial<DisposalListQuery> = {}): Promise<DisposalEntry[]> {
    assertCanRead(user.role, 'o descarte');
    const archived = query.archived ?? 'hide';

    const [disposedComputers, partRows, settledKeys, manualRows] = await Promise.all([
      archived === 'only' ? Promise.resolve([]) : this.repository.listDisposedComputers(),
      this.repository.listPartDisposals(archived),
      this.repository.settledTicketPartKeys(),
      this.repository.listManualDisposals(archived),
    ]);

    const entries: DisposalEntry[] = [
      ...disposedComputers.map(computerToDisposalEntry),
      ...partRows.map((row) =>
        partMovementToDisposalEntry(
          row,
          Boolean(
            row.movement.ticketId &&
              settledKeys.has(`${row.movement.ticketId}:${row.movement.partId}`),
          ),
        ),
      ),
      ...manualRows.map(manualItemToDisposalEntry),
    ];

    return entries
      .filter((entry) => matchesDisposalQuery(entry, query))
      .sort((left, right) => Date.parse(right.disposedAt) - Date.parse(left.disposedAt));
  }

  async create(user: RequestUser, input: ParsedCreateDisposalInput): Promise<DisposalEntry> {
    assertCanCreate(user.role, 'descartes');
    const type = (await this.ensureReason(user, input.type)).value;
    const normalized: ParsedCreateDisposalInput = { ...input, type };

    if (normalized.origin === 'computer') return this.createComputerDisposal(user, normalized);
    if (normalized.origin === 'part') return this.createPartDisposal(user, normalized);

    return this.createManualDisposal(user, normalized);
  }

  async updateManual(
    user: RequestUser,
    id: number,
    input: ParsedUpdateManualDisposalInput,
  ): Promise<DisposalEntry> {
    assertCanRead(user.role, 'o descarte');
    const current = await this.repository.findManualDisposalById(id);
    if (!current) throw new NotFoundException(DISPOSAL_NOT_FOUND);
    assertCanModifyRecord(user.role, user.email, current.item.createdBy, 'Este descarte');

    const type = input.type ? (await this.ensureReason(user, input.type)).value : undefined;

    await this.assertLinksExist({
      computerId: input.computerId ?? null,
      partId: input.partId ?? null,
      ticketId: input.ticketId ?? null,
    });
    await this.repository.updateManualDisposal(id, {
      ...buildManualPatch({ ...input, ...(type !== undefined ? { type } : {}) }),
      updatedAt: new Date(),
      updatedBy: user.email,
    });

    const updated = await this.repository.findManualDisposalById(id);
    if (!updated) throw new NotFoundException(DISPOSAL_NOT_FOUND);

    return manualItemToDisposalEntry(updated);
  }

  async revert(user: RequestUser, origin: DisposalOrigin, id: number): Promise<void> {
    assertCanRead(user.role, 'o descarte');

    if (origin === 'computer') {
      await this.computers.restore(user, id);
      return;
    }
    if (origin === 'part') {
      await this.revertPartDisposal(user, id);
      return;
    }

    await this.revertManualDisposal(user, id);
  }

  async unarchive(user: RequestUser, origin: DisposalOrigin, id: number): Promise<DisposalEntry> {
    assertCanRead(user.role, 'o descarte');

    if (origin === 'computer') {
      throw new BadRequestException(
        'Máquinas devolvidas podem ser descartadas novamente pelo cadastro.',
      );
    }
    if (origin === 'part') return this.unarchivePartDisposal(user, id);

    return this.unarchiveManualDisposal(user, id);
  }

  private async ensureReason(user: RequestUser, rawName: string): Promise<DisposalReasonOption> {
    const name = rawName.trim().replace(/\s+/g, ' ');
    const existing = findReasonMatch(await this.reasonOptions(user), name);
    if (existing) return existing;

    await this.repository.insertReason(name, user.email);

    return { value: name, label: disposalTypeLabel(name) };
  }

  private async createComputerDisposal(
    user: RequestUser,
    input: ParsedCreateDisposalInput,
  ): Promise<DisposalEntry> {
    if (!input.computerId) throw new UnprocessableEntityException('Escolha a máquina para descartar.');
    const ticketId = input.ticketId ?? null;
    await this.assertLinksExist({ ticketId });
    await this.computers.dispose(user, input.computerId, {
      type: input.type,
      reason: input.reason ?? null,
    });
    if (ticketId !== null) {
      await this.repository.setComputerDisposalTicket(input.computerId, ticketId);
    }

    const row = await this.repository.findDisposedComputerById(input.computerId);
    if (!row) throw new NotFoundException(DISPOSAL_NOT_FOUND);

    return computerToDisposalEntry(row);
  }

  private async createPartDisposal(
    user: RequestUser,
    input: ParsedCreateDisposalInput,
  ): Promise<DisposalEntry> {
    if (!input.partId) throw new UnprocessableEntityException('Escolha a peça do estoque.');
    const computerId = input.computerId ?? null;
    const ticketId = input.ticketId ?? null;
    await this.assertLinksExist({ computerId, ticketId });

    const movementId = await this.repository.createPartDisposal({
      partId: input.partId,
      quantity: input.quantity ?? 1,
      type: input.type,
      reason: input.reason ?? null,
      computerId,
      ticketId,
      createdBy: user.email,
    });
    const row = await this.repository.findPartDisposalById(movementId);
    if (!row) throw new NotFoundException(DISPOSAL_NOT_FOUND);

    return partMovementToDisposalEntry(row, false);
  }

  private async createManualDisposal(
    user: RequestUser,
    input: ParsedCreateDisposalInput,
  ): Promise<DisposalEntry> {
    const name = input.name?.trim();
    if (!name) throw new UnprocessableEntityException('Informe o nome do item descartado.');
    const computerId = input.computerId ?? null;
    const partId = input.partId ?? null;
    const ticketId = input.ticketId ?? null;
    await this.assertLinksExist({ computerId, partId, ticketId });

    const id = await this.repository.insertManualDisposal({
      name,
      category: input.category ?? 'other',
      quantity: input.quantity ?? 1,
      type: input.type,
      reason: input.reason ?? null,
      computerId,
      partId,
      ticketId,
      createdBy: user.email,
    });
    const row = await this.repository.findManualDisposalById(id);
    if (!row) throw new NotFoundException(DISPOSAL_NOT_FOUND);

    return manualItemToDisposalEntry(row);
  }

  private async revertPartDisposal(user: RequestUser, id: number): Promise<void> {
    const current = await this.repository.findPartDisposalById(id);
    if (!current) throw new NotFoundException(DISPOSAL_NOT_FOUND);
    assertCanModifyRecord(user.role, user.email, current.movement.createdBy, 'Este descarte');

    const ticketId = current.movement.ticketId;
    if (
      ticketId !== null &&
      (await this.repository.hasSettledTicketPart(ticketId, current.movement.partId))
    ) {
      throw new UnprocessableEntityException(ticketMovementMessage(ticketId));
    }

    await this.repository.revertPartDisposal(id, current.movement.partId, user.id);
  }

  private async revertManualDisposal(user: RequestUser, id: number): Promise<void> {
    const current = await this.repository.findManualDisposalById(id);
    if (!current) throw new NotFoundException(DISPOSAL_NOT_FOUND);
    assertCanModifyRecord(user.role, user.email, current.item.createdBy, 'Este descarte');

    await this.repository.archiveManualDisposal(id, user.id);
  }

  private async unarchivePartDisposal(user: RequestUser, id: number): Promise<DisposalEntry> {
    const current = await this.repository.findPartDisposalById(id, 'only');
    if (!current) throw new NotFoundException(DISPOSAL_NOT_FOUND);
    assertCanModifyRecord(user.role, user.email, current.movement.createdBy, 'Este descarte');

    await this.repository.unarchivePartDisposal(id, current.movement.partId);
    const restored = await this.repository.findPartDisposalById(id);
    if (!restored) throw new NotFoundException(DISPOSAL_NOT_FOUND);

    return partMovementToDisposalEntry(restored, false);
  }

  private async unarchiveManualDisposal(user: RequestUser, id: number): Promise<DisposalEntry> {
    const current = await this.repository.findManualDisposalById(id, 'only');
    if (!current) throw new NotFoundException(DISPOSAL_NOT_FOUND);
    assertCanModifyRecord(user.role, user.email, current.item.createdBy, 'Este descarte');

    await this.repository.unarchiveManualDisposal(id);
    const restored = await this.repository.findManualDisposalById(id);
    if (!restored) throw new NotFoundException(DISPOSAL_NOT_FOUND);

    return manualItemToDisposalEntry(restored);
  }

  private async assertLinksExist(links: {
    computerId?: number | null;
    partId?: number | null;
    ticketId?: number | null;
  }): Promise<void> {
    if (links.ticketId && !(await this.repository.existsTicket(links.ticketId))) {
      throw new NotFoundException(TICKET_NOT_FOUND);
    }
    if (links.computerId && !(await this.repository.existsComputer(links.computerId))) {
      throw new NotFoundException(COMPUTER_NOT_FOUND);
    }
    if (links.partId && !(await this.repository.existsPart(links.partId))) {
      throw new NotFoundException(PART_NOT_FOUND);
    }
  }
}

function buildManualPatch(input: ParsedUpdateManualDisposalInput) {
  return {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.category !== undefined ? { category: input.category } : {}),
    ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
    ...(input.type !== undefined ? { type: input.type } : {}),
    ...(input.reason !== undefined ? { reason: input.reason } : {}),
    ...(input.computerId !== undefined ? { computerId: input.computerId } : {}),
    ...(input.partId !== undefined ? { partId: input.partId } : {}),
    ...(input.ticketId !== undefined ? { ticketId: input.ticketId } : {}),
  };
}

function mergeReasonOptions(names: readonly string[]): DisposalReasonOption[] {
  const byLabel = new Map<string, DisposalReasonOption>();
  for (const raw of names) {
    const value = raw.trim();
    if (!value) continue;
    const label = disposalTypeLabel(value);
    const key = label.toLocaleLowerCase('pt-BR');
    if (!byLabel.has(key)) byLabel.set(key, { value, label });
  }

  return [...byLabel.values()].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}

function findReasonMatch(
  options: readonly DisposalReasonOption[],
  name: string,
): DisposalReasonOption | undefined {
  const wanted = name.toLocaleLowerCase('pt-BR');

  return options.find(
    (option) =>
      option.value.toLocaleLowerCase('pt-BR') === wanted ||
      option.label.toLocaleLowerCase('pt-BR') === wanted,
  );
}
