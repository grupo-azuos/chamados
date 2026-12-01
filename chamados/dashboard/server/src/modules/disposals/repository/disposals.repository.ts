import { Inject, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import {
  disposalReasonFromType,
  type DisposalType,
} from '@template/shared/domain/disposal.util';
import {
  balanceAfter,
  fitsInStock,
  type PartCategory,
} from '@template/shared/domain/part-catalog.util';
import { type ArchivedFilter } from '@template/shared/schemas/archive.schema';
import { and, asc, desc, eq, isNotNull, isNull } from 'drizzle-orm';

import { archiveValues, archivedCondition } from '../../../lib/db/archive.util';
import { runQuery } from '../../../lib/db/db-error.util';
import { DB } from '../../../lib/db/db.token';
import { type Database, type DatabaseExecutor } from '../../../lib/db/db.type';
import { computers } from '../../../lib/db/schema/computers.schema';
import { type DisposalItemInsert, disposalItems } from '../../../lib/db/schema/disposal-items.schema';
import { disposalReasons } from '../../../lib/db/schema/disposal-reasons.schema';
import { partMovements } from '../../../lib/db/schema/part-movements.schema';
import { type PartRow, parts } from '../../../lib/db/schema/parts.schema';
import { ticketStockItems } from '../../../lib/db/schema/ticket-stock-items.schema';
import { tickets } from '../../../lib/db/schema/tickets.schema';
import {
  type DisposedComputerRow,
  type ManualDisposalRow,
  type PartDisposalRow,
} from '../mapper/disposals.mapper';

const PART_NOT_FOUND = 'Peça não encontrada no estoque. Recarregue a lista.';
const NEGATIVE_AFTER_REVERT =
  'Estornar este descarte deixaria o saldo da peça inconsistente. Confira o extrato do estoque.';

const computerLinkColumns = {
  id: computers.id,
  name: computers.name,
  displayName: computers.displayName,
  kind: computers.kind,
  departmentId: computers.departmentId,
  responsibleId: computers.responsibleId,
  os: computers.os,
  platform: computers.platform,
  cpuModel: computers.cpuModel,
  totalMemoryBytes: computers.totalMemoryBytes,
  totalDiskBytes: computers.totalDiskBytes,
  localIp: computers.localIp,
  macAddress: computers.macAddress,
  agentVersion: computers.agentVersion,
  lastSeenAt: computers.lastSeenAt,
  notes: computers.notes,
};

const partLinkColumns = {
  id: parts.id,
  name: parts.name,
  category: parts.category,
  condition: parts.condition,
  balance: parts.balance,
};

const ticketLinkColumns = {
  id: tickets.id,
  status: tickets.status,
  priority: tickets.priority,
  problemType: tickets.problemType,
  requesterName: tickets.requesterName,
  assignee: tickets.assignee,
  department: tickets.department,
  description: tickets.description,
  createdAt: tickets.createdAt,
};

export type CreatePartDisposalValues = {
  partId: number;
  quantity: number;
  type: DisposalType;
  reason: string | null;
  computerId: number | null;
  ticketId: number | null;
  createdBy: string;
};

/**
 * Acesso ao banco da tela unificada de Descarte da Infraestrutura: lê máquinas descartadas,
 * descartes do estoque (`part_movements`), itens livres (`disposal_items`) e catálogo de motivos.
 */
@Injectable()
export class DisposalsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async listReasonNames(): Promise<string[]> {
    const [catalog, manual, movement, computer] = await Promise.all([
      runQuery(
        this.db.select({ name: disposalReasons.name }).from(disposalReasons),
        'listar motivos de descarte cadastrados',
      ),
      runQuery(
        this.db.selectDistinct({ name: disposalItems.type }).from(disposalItems),
        'listar motivos usados em itens livres',
      ),
      runQuery(
        this.db
          .selectDistinct({ name: partMovements.disposalType })
          .from(partMovements)
          .where(isNotNull(partMovements.disposalType)),
        'listar motivos usados em descartes de estoque',
      ),
      runQuery(
        this.db
          .selectDistinct({ name: computers.disposalType })
          .from(computers)
          .where(isNotNull(computers.disposalType)),
        'listar motivos usados em máquinas descartadas',
      ),
    ]);

    return [...catalog, ...manual, ...movement, ...computer]
      .map((row) => row.name?.trim() ?? '')
      .filter(Boolean);
  }

  async insertReason(name: string, createdBy: string): Promise<void> {
    await runQuery(
      this.db.insert(disposalReasons).values({ name, createdBy }).onConflictDoNothing(),
      'cadastrar motivo de descarte',
    );
  }

  async listDisposedComputers(): Promise<DisposedComputerRow[]> {
    return runQuery(
      this.db
        .select({
          computer: computers,
          ticket: ticketLinkColumns,
        })
        .from(computers)
        .leftJoin(tickets, eq(computers.disposalTicketId, tickets.id))
        .where(and(eq(computers.isArchived, false), isNotNull(computers.disposedAt)))
        .orderBy(desc(computers.disposedAt), desc(computers.id)),
      'computadores descartados',
    );
  }

  async findDisposedComputerById(id: number): Promise<DisposedComputerRow | null> {
    const [row] = await runQuery(
      this.db
        .select({
          computer: computers,
          ticket: ticketLinkColumns,
        })
        .from(computers)
        .leftJoin(tickets, eq(computers.disposalTicketId, tickets.id))
        .where(eq(computers.id, id)),
      'computador descartado',
    );

    return row ?? null;
  }

  async setComputerDisposalTicket(id: number, ticketId: number | null): Promise<void> {
    await runQuery(
      this.db.update(computers).set({ disposalTicketId: ticketId }).where(eq(computers.id, id)),
      'vínculo de chamado no descarte do computador',
    );
  }

  async listPartDisposals(archived: ArchivedFilter = 'hide'): Promise<PartDisposalRow[]> {
    const condition = archivedCondition(partMovements.archivedAt, archived);
    return runQuery(
      this.db
        .select({
          movement: partMovements,
          part: partLinkColumns,
          computer: computerLinkColumns,
          ticket: ticketLinkColumns,
        })
        .from(partMovements)
        .leftJoin(parts, eq(partMovements.partId, parts.id))
        .leftJoin(computers, eq(partMovements.computerId, computers.id))
        .leftJoin(tickets, eq(partMovements.ticketId, tickets.id))
        .where(and(eq(partMovements.type, 'disposal'), condition))
        .orderBy(desc(partMovements.createdAt), desc(partMovements.id)),
      'descartes de peças do estoque',
    );
  }

  async findPartDisposalById(
    id: number,
    archived: ArchivedFilter = 'hide',
  ): Promise<PartDisposalRow | null> {
    const condition = archivedCondition(partMovements.archivedAt, archived);
    const [row] = await runQuery(
      this.db
        .select({
          movement: partMovements,
          part: partLinkColumns,
          computer: computerLinkColumns,
          ticket: ticketLinkColumns,
        })
        .from(partMovements)
        .leftJoin(parts, eq(partMovements.partId, parts.id))
        .leftJoin(computers, eq(partMovements.computerId, computers.id))
        .leftJoin(tickets, eq(partMovements.ticketId, tickets.id))
        .where(and(eq(partMovements.id, id), eq(partMovements.type, 'disposal'), condition)),
      'descarte de peça do estoque',
    );

    return row ?? null;
  }

  /** Pares `ticketId:partId` baixados pelo encerramento de chamado (só desfazem reabrindo o chamado). */
  async settledTicketPartKeys(): Promise<Set<string>> {
    const rows = await runQuery(
      this.db
        .select({ ticketId: ticketStockItems.ticketId, partId: ticketStockItems.partId })
        .from(ticketStockItems)
        .where(
          and(
            isNotNull(ticketStockItems.partId),
            eq(ticketStockItems.direction, 'disposal'),
            isNotNull(ticketStockItems.settledAt),
            isNull(ticketStockItems.archivedAt),
          ),
        ),
      'vínculos de descarte baixados por chamado',
    );

    return new Set(rows.map((row) => `${row.ticketId}:${row.partId}`));
  }

  async hasSettledTicketPart(ticketId: number, partId: number): Promise<boolean> {
    const [row] = await runQuery(
      this.db
        .select({ id: ticketStockItems.id })
        .from(ticketStockItems)
        .where(
          and(
            eq(ticketStockItems.partId, partId),
            eq(ticketStockItems.direction, 'disposal'),
            eq(ticketStockItems.ticketId, ticketId),
            isNotNull(ticketStockItems.settledAt),
            isNull(ticketStockItems.archivedAt),
          ),
        )
        .limit(1),
      'conferência de movimento baixado por chamado',
    );

    return Boolean(row);
  }

  async createPartDisposal(values: CreatePartDisposalValues): Promise<number> {
    return this.db.transaction(async (tx) => {
      const part = await this.lockPart(values.partId, tx);
      if (!part) throw new NotFoundException(PART_NOT_FOUND);
      if (!fitsInStock(part.balance, 'disposal', values.quantity)) {
        throw new UnprocessableEntityException(insufficientStockMessage(part, values.quantity));
      }

      const balance = balanceAfter(part.balance, 'disposal', values.quantity);
      const [inserted] = await runQuery(
        tx
          .insert(partMovements)
          .values({
            partId: values.partId,
            type: 'disposal',
            disposalType: values.type,
            reason: disposalReasonFromType(values.type),
            quantity: values.quantity,
            balanceAfter: balance,
            computerId: values.computerId,
            ticketId: values.ticketId,
            handledBy: null,
            note: values.reason,
            createdBy: values.createdBy,
          })
          .returning({ id: partMovements.id }),
        'registro de descarte de peça do estoque',
      );
      await runQuery(
        tx.update(parts).set({ balance }).where(eq(parts.id, values.partId)),
        'saldo da peça após descarte',
      );
      if (!inserted) throw new NotFoundException(PART_NOT_FOUND);

      return inserted.id;
    });
  }

  async revertPartDisposal(movementId: number, partId: number, actorId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.lockPart(partId, tx);
      await runQuery(
        tx
          .update(partMovements)
          .set(archiveValues(true, actorId))
          .where(eq(partMovements.id, movementId)),
        'estorno de descarte de peça',
      );
      await this.recalculatePartBalance(partId, tx);
    });
  }

  async unarchivePartDisposal(movementId: number, partId: number): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.lockPart(partId, tx);
      await runQuery(
        tx
          .update(partMovements)
          .set(archiveValues(false, null))
          .where(eq(partMovements.id, movementId)),
        'restauração de descarte de peça',
      );
      await this.recalculatePartBalance(partId, tx);
    });
  }

  async listManualDisposals(archived: ArchivedFilter = 'hide'): Promise<ManualDisposalRow[]> {
    const condition = archivedCondition(disposalItems.archivedAt, archived);
    return runQuery(
      this.db
        .select({
          item: disposalItems,
          computer: computerLinkColumns,
          part: partLinkColumns,
          ticket: ticketLinkColumns,
        })
        .from(disposalItems)
        .leftJoin(computers, eq(disposalItems.computerId, computers.id))
        .leftJoin(parts, eq(disposalItems.partId, parts.id))
        .leftJoin(tickets, eq(disposalItems.ticketId, tickets.id))
        .where(condition)
        .orderBy(desc(disposalItems.createdAt), desc(disposalItems.id)),
      'itens livres descartados',
    );
  }

  async findManualDisposalById(
    id: number,
    archived: ArchivedFilter = 'hide',
  ): Promise<ManualDisposalRow | null> {
    const condition = archivedCondition(disposalItems.archivedAt, archived);
    const [row] = await runQuery(
      this.db
        .select({
          item: disposalItems,
          computer: computerLinkColumns,
          part: partLinkColumns,
          ticket: ticketLinkColumns,
        })
        .from(disposalItems)
        .leftJoin(computers, eq(disposalItems.computerId, computers.id))
        .leftJoin(parts, eq(disposalItems.partId, parts.id))
        .leftJoin(tickets, eq(disposalItems.ticketId, tickets.id))
        .where(and(eq(disposalItems.id, id), condition)),
      'item livre descartado',
    );

    return row ?? null;
  }

  async insertManualDisposal(
    values: Omit<DisposalItemInsert, 'category'> & { category: PartCategory },
  ): Promise<number> {
    const [inserted] = await runQuery(
      this.db.insert(disposalItems).values(values).returning({ id: disposalItems.id }),
      'cadastro de item livre no descarte',
    );
    if (!inserted) throw new NotFoundException('Não consegui salvar o descarte.');

    return inserted.id;
  }

  async updateManualDisposal(
    id: number,
    values: Partial<
      Pick<
        DisposalItemInsert,
        'name' | 'category' | 'quantity' | 'type' | 'reason' | 'computerId' | 'partId' | 'ticketId'
      >
    > & { updatedAt: Date; updatedBy: string },
  ): Promise<void> {
    await runQuery(
      this.db.update(disposalItems).set(values).where(eq(disposalItems.id, id)),
      'edição de item livre no descarte',
    );
  }

  async archiveManualDisposal(id: number, actorId: string): Promise<void> {
    await runQuery(
      this.db
        .update(disposalItems)
        .set(archiveValues(true, actorId))
        .where(eq(disposalItems.id, id)),
      'remoção de item livre do descarte',
    );
  }

  async unarchiveManualDisposal(id: number): Promise<void> {
    await runQuery(
      this.db
        .update(disposalItems)
        .set(archiveValues(false, null))
        .where(eq(disposalItems.id, id)),
      'restauração de item livre no descarte',
    );
  }

  async existsComputer(id: number): Promise<boolean> {
    const [row] = await runQuery(
      this.db.select({ id: computers.id }).from(computers).where(eq(computers.id, id)).limit(1),
      'conferência de computador vinculado',
    );

    return Boolean(row);
  }

  async existsPart(id: number): Promise<boolean> {
    const [row] = await runQuery(
      this.db.select({ id: parts.id }).from(parts).where(eq(parts.id, id)).limit(1),
      'conferência de peça vinculada',
    );

    return Boolean(row);
  }

  async existsTicket(id: number): Promise<boolean> {
    const [row] = await runQuery(
      this.db.select({ id: tickets.id }).from(tickets).where(eq(tickets.id, id)).limit(1),
      'conferência de chamado vinculado',
    );

    return Boolean(row);
  }

  private async lockPart(id: number, tx: DatabaseExecutor): Promise<PartRow | null> {
    const [row] = await runQuery(
      tx.select().from(parts).where(eq(parts.id, id)).for('update'),
      'trava da peça no estoque',
    );

    return row ?? null;
  }

  private async recalculatePartBalance(partId: number, tx: DatabaseExecutor): Promise<void> {
    const rows = await runQuery(
      tx
        .select()
        .from(partMovements)
        .where(and(eq(partMovements.partId, partId), isNull(partMovements.archivedAt)))
        .orderBy(asc(partMovements.createdAt), asc(partMovements.id)),
      'recalculo do extrato da peça',
    );

    let balance = 0;
    for (const row of rows) {
      balance = balanceAfter(balance, row.type, row.quantity);
      if (balance < 0) throw new UnprocessableEntityException(NEGATIVE_AFTER_REVERT);
      if (row.balanceAfter !== balance) {
        await runQuery(
          tx.update(partMovements).set({ balanceAfter: balance }).where(eq(partMovements.id, row.id)),
          'atualização do saldo após estorno',
        );
      }
    }

    await runQuery(
      tx.update(parts).set({ balance }).where(eq(parts.id, partId)),
      'saldo final da peça após estorno',
    );
  }
}

function insufficientStockMessage(part: PartRow, quantity: number): string {
  if (part.balance === 0) {
    return `Não há ${part.name} na prateleira do estoque para descartar.`;
  }

  return `Só há ${part.balance} de ${part.name} no estoque, e o descarte pede ${quantity}.`;
}
