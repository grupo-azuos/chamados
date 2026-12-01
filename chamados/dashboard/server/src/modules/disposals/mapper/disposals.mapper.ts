import {
  disposalOriginLabel,
  disposalTypeFromReason,
  disposalTypeLabel,
} from '@template/shared/domain/disposal.util';
import { disposalReasonLabel } from '@template/shared/domain/inventory-stock.util';
import { partCategoryLabel, type PartCategory } from '@template/shared/domain/part-catalog.util';
import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
import { type DisposalEntry, type DisposalListQuery } from '@template/shared/schemas/disposal.schema';

import { toArchive } from '../../../lib/db/archive.util';
import { type ComputerRow } from '../../../lib/db/schema/computers.schema';
import { type DisposalItemRow } from '../../../lib/db/schema/disposal-items.schema';
import { type PartMovementRow } from '../../../lib/db/schema/part-movements.schema';
import { departmentNameOf, personOf } from '../../../lib/db/reference-names.util';

export type ComputerLinkRow = {
  id: number;
  name: string;
  displayName: string | null;
  departmentId: number | null;
};

export type PartLinkRow = {
  id: number;
  name: string;
  category: PartCategory;
};

export type PartDisposalRow = {
  movement: PartMovementRow;
  part: PartLinkRow | null;
  computer: ComputerLinkRow | null;
};

export type ManualDisposalRow = {
  item: DisposalItemRow;
  computer: ComputerLinkRow | null;
  part: PartLinkRow | null;
};

/** Rótulo amigável de uma máquina vinculada. */
export function computerLabelOf(computer: ComputerLinkRow | null): string | null {
  if (!computer) return null;

  return computer.displayName?.trim() || computer.name;
}

function ticketLinkOf(ticketId: number | null | undefined): {
  ticketId: number | null;
  ticketProtocol: string | null;
} {
  if (!ticketId) return { ticketId: null, ticketProtocol: null };

  return { ticketId, ticketProtocol: formatTicketProtocol(ticketId) };
}

function linkedComputerFields(
  computer: ComputerLinkRow | null,
  fallbackId: number | null,
): Pick<DisposalEntry, 'department' | 'computerId' | 'computerLabel'> {
  return {
    department: computer ? departmentNameOf(computer.departmentId) : null,
    computerId: computer ? computer.id : fallbackId,
    computerLabel: computerLabelOf(computer),
  };
}

function linkedPartFields(
  part: PartLinkRow | null,
  fallbackId: number | null,
): Pick<DisposalEntry, 'partId' | 'partName'> {
  return {
    partId: part ? part.id : fallbackId,
    partName: part ? part.name : null,
  };
}

function movementReasonOf(movement: PartMovementRow): string | null {
  const trimmed = movement.note?.trim();
  if (trimmed) return trimmed;

  return movement.reason ? disposalReasonLabel(movement.reason) : null;
}

/** Computador descartado vira entrada unificada da tela de Descarte. */
export function computerToDisposalEntry(row: ComputerRow): DisposalEntry {
  const label = row.displayName?.trim() || row.name;
  const responsible = personOf(row.responsibleId);
  const disposedAt = row.disposedAt ?? row.createdAt;

  return {
    key: `computer:${row.id}`,
    origin: 'computer',
    recordId: row.id,
    name: label,
    code: row.name,
    category: 'desktop',
    quantity: 1,
    type: row.disposalType ?? 'scrap',
    reason: row.disposalReason,
    department: departmentNameOf(row.departmentId),
    responsibleId: row.responsibleId,
    responsibleName: responsible ? responsible.name : null,
    computerKind: row.kind,
    computerId: row.id,
    computerLabel: label,
    partId: null,
    partName: null,
    ...ticketLinkOf(row.disposalTicketId),
    canRevert: true,
    disposedAt: disposedAt.toISOString(),
    createdBy: row.updatedBy ?? row.createdBy,
    archive: null,
  };
}

/** Movimentação de descarte do depósito (`part_movements`) vira entrada unificada. */
export function partMovementToDisposalEntry(
  row: PartDisposalRow,
  isSettledByTicket: boolean,
): DisposalEntry {
  const { movement, part, computer } = row;

  return {
    key: `part:${movement.id}`,
    origin: 'part',
    recordId: movement.id,
    name: part ? part.name : 'Peça do depósito',
    code: part ? partCategoryLabel(part.category) : null,
    category: part ? part.category : null,
    quantity: movement.quantity,
    type: movement.disposalType ?? disposalTypeFromReason(movement.reason),
    reason: movementReasonOf(movement),
    responsibleId: null,
    responsibleName: null,
    computerKind: null,
    ...linkedComputerFields(computer, movement.computerId),
    ...linkedPartFields(part, movement.partId),
    ...ticketLinkOf(movement.ticketId),
    canRevert: !isSettledByTicket,
    disposedAt: movement.createdAt.toISOString(),
    createdBy: movement.createdBy,
    archive: toArchive(movement),
  };
}

/** Item livre (`disposal_items`) vira entrada unificada. */
export function manualItemToDisposalEntry(row: ManualDisposalRow): DisposalEntry {
  const { item, computer, part } = row;

  return {
    key: `manual:${item.id}`,
    origin: 'manual',
    recordId: item.id,
    name: item.name,
    code: partCategoryLabel(item.category),
    category: item.category,
    quantity: item.quantity,
    type: item.type,
    reason: item.reason,
    responsibleId: null,
    responsibleName: null,
    computerKind: null,
    ...linkedComputerFields(computer, item.computerId),
    ...linkedPartFields(part, item.partId),
    ...ticketLinkOf(item.ticketId),
    canRevert: true,
    disposedAt: item.createdAt.toISOString(),
    createdBy: item.createdBy,
    archive: toArchive(item),
  };
}

/** Filtra as entradas pelos critérios opcionais de query (`origin`, `type`, `ticketId`, `search`). */
export function matchesDisposalQuery(
  entry: DisposalEntry,
  query: Partial<DisposalListQuery>,
): boolean {
  if (query.origin && entry.origin !== query.origin) return false;
  if (query.type && entry.type !== query.type) return false;
  if (query.ticketId && entry.ticketId !== query.ticketId) return false;

  const term = query.search?.trim().toLocaleLowerCase('pt-BR');
  if (!term) return true;

  return searchableFieldsOf(entry).some((text) => text.toLocaleLowerCase('pt-BR').includes(term));
}

function searchableFieldsOf(entry: DisposalEntry): string[] {
  return [
    entry.name,
    entry.code ?? '',
    entry.reason ?? '',
    entry.department ?? '',
    entry.responsibleName ?? '',
    entry.computerLabel ?? '',
    entry.partName ?? '',
    entry.ticketProtocol ?? '',
    disposalOriginLabel(entry.origin),
    disposalTypeLabel(entry.type),
  ];
}
