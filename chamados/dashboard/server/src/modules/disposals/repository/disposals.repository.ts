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
import { type ComputerRow, computers } from '../../../lib/db/schema/computers.schema';
import { type DisposalItemInsert, disposalItems } from '../../../lib/db/schema/disposal-items.schema';
import { partMovements } from '../../../lib/db/schema/part-movements.schema';
import { type PartRow, parts } from '../../../lib/db/schema/parts.schema';
import { ticketStockItems } from '../../../lib/db/schema/ticket-stock-items.schema';
import { tickets } from '../../../lib/db/schema/tickets.schema';
import { type ManualDisposalRow, type PartDisposalRow } from '../mapper/disposals.mapper';

const PART_NOT_FOUND = 'Peça não encontrada no depósito. Recarregue a lista.';
const NEGATIVE_AFTER_REVERT =
  'Estornar este descarte deixaria o saldo da peça inconsistente. Confira o extrato do depósito.';

const computerLinkColumns = {
  id: computers.id,
  name: computers.name,
  displayName: computers.displayName,
  departmentId: computers.departmentId,
};

const partLinkColumns = {
  id: parts.id,
  name: parts.name,
  category: parts.category,
};

export type CreatePartDisposalValues = {
  partId: number;
  quantity: number;
  type: DisposalType;
  reason: string;
  computerId: number | null;
  ticketId: number | null;
  createdBy: string;
};

/**
 * Acesso ao banco da tela unificada de Descarte da Infraestrutura: lê computadores descartados,
 * descartes do depósito (`part_movements`) e itens livres (`disposal_items`).
 */
@Injectable()
export class DisposalsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async listDisposedComputers(): Promise<ComputerRow[]> {
    return runQuery(
      this.db
        .select()
        .from(computers)
        .where(and(eq(computers.isArchived, false), isNotNull(computers.disposedAt)))
        .orderBy(desc(computers.disposedAt), desc(computers.id)),
      'computadores descartados',
    );
  }

  async findDisposedComputerById(id: number): Promise<ComputerRow | null> {
    const [row] = await runQuery(
      this.db.select().from(computers).where(eq(computers.id, id)),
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
        })
        .from(partMovements)
        .leftJoin(parts, eq(partMovements.partId, parts.id))
        .leftJoin(computers, eq(partMovements.computerId, computers.id))
        .where(and(eq(partMovements.type, 'disposal'), condition))
        .orderBy(desc(partMovements.createdAt), desc(partMovements.id)),
      'descartes de peças do depósito',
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
        })
        .from(partMovements)
        .leftJoin(parts, eq(partMovements.partId, parts.id))
        .leftJoin(computers, eq(partMovements.computerId, computers.id))
        .where(and(eq(partMovements.id, id), eq(partMovements.type, 'disposal'), condition)),
      'descarte de peça do depósito',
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
        'registro de descarte de peça do depósito',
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
        })
        .from(disposalItems)
        .leftJoin(computers, eq(disposalItems.computerId, computers.id))
        .leftJoin(parts, eq(disposalItems.partId, parts.id))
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
        })
        .from(disposalItems)
        .leftJoin(computers, eq(disposalItems.computerId, computers.id))
        .leftJoin(parts, eq(disposalItems.partId, parts.id))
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
      'trava da peça no depósito',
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
    return `Não há ${part.name} na prateleira do depósito para descartar.`;
  }

  return `Só há ${part.balance} de ${part.name} no depósito, e o descarte pede ${quantity}.`;
}
