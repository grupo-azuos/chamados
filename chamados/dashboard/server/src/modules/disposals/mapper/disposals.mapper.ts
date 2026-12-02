import {
  disposalOriginLabel,
  disposalTypeFromReason,
  disposalTypeLabel,
} from '@template/shared/domain/disposal.util';
import { type ComputerKind } from '@template/shared/domain/computer-kind.util';
import {
  partCategoryLabel,
  type PartCategory,
  type PartCondition,
} from '@template/shared/domain/part-catalog.util';
import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
import {
  type TicketPriority,
  type TicketStatus,
} from '@template/shared/domain/ticket-status.util';
import {
  type DisposalComputerMeta,
  type DisposalEntry,
  type DisposalListQuery,
  type DisposalPartMeta,
  type DisposalTicketMeta,
} from '@template/shared/schemas/disposal.schema';

import { toArchive } from '../../../lib/db/archive.util';
import { type ComputerRow } from '../../../lib/db/schema/computers.schema';
import { type DisposalItemRow } from '../../../lib/db/schema/disposal-items.schema';
import { type PartMovementRow } from '../../../lib/db/schema/part-movements.schema';
import { departmentNameOf, personOf } from '../../../lib/db/reference-names.util';

export type ComputerLinkRow = {
  id: number;
  name: string;
  displayName: string | null;
  kind?: ComputerKind | null;
  departmentId: number | null;
  responsibleId?: string | null;
  os?: string | null;
  platform?: string | null;
  cpuModel?: string | null;
  totalMemoryBytes?: number | null;
  totalDiskBytes?: number | null;
  localIp?: string | null;
  macAddress?: string | null;
  agentVersion?: string | null;
  lastSeenAt?: Date | null;
  notes?: string | null;
};

export type PartLinkRow = {
  id: number;
  name: string;
  category: PartCategory;
  condition?: PartCondition;
  balance?: number;
};

export type TicketLinkRow = {
  id: number;
  status: TicketStatus;
  priority: TicketPriority;
  problemType: string;
  requesterName: string;
  assignee: string | null;
  department: string;
  description: string;
  createdAt: Date;
};

export type DisposedComputerRow = {
  computer: ComputerRow;
  ticket: TicketLinkRow | null;
};

export type PartDisposalRow = {
  movement: PartMovementRow;
  part: PartLinkRow | null;
  computer: ComputerLinkRow | null;
  ticket?: TicketLinkRow | null;
};

export type ManualDisposalRow = {
  item: DisposalItemRow;
  computer: ComputerLinkRow | null;
  part: PartLinkRow | null;
  ticket?: TicketLinkRow | null;
};

/** Rótulo amigável de uma máquina vinculada. */
export function computerLabelOf(computer: ComputerLinkRow | null): string | null {
  if (!computer) return null;

  return computer.displayName?.trim() || computer.name;
}

function computerSystemMetaOf(
  computer: ComputerLinkRow,
): Pick<
  DisposalComputerMeta,
  'os' | 'platform' | 'cpuModel' | 'totalMemoryBytes' | 'totalDiskBytes'
> {
  return {
    os: computer.os ?? null,
    platform: computer.platform ?? null,
    cpuModel: computer.cpuModel ?? null,
    totalMemoryBytes: computer.totalMemoryBytes ?? null,
    totalDiskBytes: computer.totalDiskBytes ?? null,
  };
}

function computerNetworkMetaOf(
  computer: ComputerLinkRow,
): Pick<DisposalComputerMeta, 'localIp' | 'macAddress' | 'agentVersion' | 'lastSeenAt' | 'notes'> {
  return {
    localIp: computer.localIp ?? null,
    macAddress: computer.macAddress ?? null,
    agentVersion: computer.agentVersion ?? null,
    lastSeenAt: computer.lastSeenAt ? computer.lastSeenAt.toISOString() : null,
    notes: computer.notes ?? null,
  };
}

function computerMetaOf(computer: ComputerLinkRow | null): DisposalComputerMeta | null {
  if (!computer) return null;
  const responsibleId = computer.responsibleId ?? null;
  const responsible = personOf(responsibleId);

  return {
    id: computer.id,
    name: computer.name,
    displayName: computer.displayName,
    kind: computer.kind ?? null,
    department: departmentNameOf(computer.departmentId),
    responsibleId,
    responsibleName: responsible ? responsible.name : null,
    ...computerSystemMetaOf(computer),
    ...computerNetworkMetaOf(computer),
  };
}

function partMetaOf(
  part: PartLinkRow | null,
  movement?: { balanceAfter: number; handledBy: string | null },
): DisposalPartMeta | null {
  if (!part) return null;

  return {
    id: part.id,
    name: part.name,
    category: part.category,
    condition: part.condition ?? 'new',
    balance: part.balance ?? 0,
    balanceAfter: movement ? movement.balanceAfter : null,
    handledBy: movement ? movement.handledBy : null,
  };
}

function ticketMetaOf(ticket: TicketLinkRow | null | undefined): DisposalTicketMeta | null {
  if (!ticket) return null;

  return {
    id: ticket.id,
    protocol: formatTicketProtocol(ticket.id),
    status: ticket.status,
    priority: ticket.priority,
    problemType: ticket.problemType,
    requesterName: ticket.requesterName,
    assignee: ticket.assignee,
    department: ticket.department,
    description: ticket.description,
    createdAt: ticket.createdAt.toISOString(),
  };
}

function ticketFieldsOf(
  ticketId: number | null | undefined,
  ticket: TicketLinkRow | null | undefined,
): Pick<DisposalEntry, 'ticketId' | 'ticketProtocol' | 'ticketMeta'> {
  const effectiveId = ticket?.id ?? ticketId ?? null;
  if (!effectiveId) return { ticketId: null, ticketProtocol: null, ticketMeta: null };

  return {
    ticketId: effectiveId,
    ticketProtocol: formatTicketProtocol(effectiveId),
    ticketMeta: ticketMetaOf(ticket),
  };
}

function linkedComputerFields(
  computer: ComputerLinkRow | null,
  fallbackId: number | null,
): Pick<
  DisposalEntry,
  | 'department'
  | 'responsibleId'
  | 'responsibleName'
  | 'computerKind'
  | 'computerId'
  | 'computerLabel'
  | 'computerMeta'
> {
  const meta = computerMetaOf(computer);

  return {
    department: meta ? meta.department : null,
    responsibleId: meta ? meta.responsibleId : null,
    responsibleName: meta ? meta.responsibleName : null,
    computerKind: meta ? meta.kind : null,
    computerId: computer ? computer.id : fallbackId,
    computerLabel: computerLabelOf(computer),
    computerMeta: meta,
  };
}

function linkedPartFields(
  part: PartLinkRow | null,
  fallbackId: number | null,
  movement?: { balanceAfter: number; handledBy: string | null },
): Pick<DisposalEntry, 'partId' | 'partName' | 'partMeta'> {
  return {
    partId: part ? part.id : fallbackId,
    partName: part ? part.name : null,
    partMeta: partMetaOf(part, movement),
  };
}

function unwrapComputerRow(input: DisposedComputerRow | ComputerRow): DisposedComputerRow {
  return 'computer' in input ? input : { computer: input, ticket: null };
}

function computerAuditFields(row: ComputerRow): Pick<
  DisposalEntry,
  'disposedAt' | 'createdBy' | 'updatedAt' | 'updatedBy'
> {
  const disposedAt = row.disposedAt ?? row.createdAt;

  return {
    disposedAt: disposedAt.toISOString(),
    createdBy: row.updatedBy ?? row.createdBy,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
    updatedBy: row.updatedBy ?? null,
  };
}

/** Computador descartado vira entrada unificada da tela de Descarte. */
export function computerToDisposalEntry(input: DisposedComputerRow | ComputerRow): DisposalEntry {
  const { computer: row, ticket } = unwrapComputerRow(input);
  const label = computerLabelOf(row) ?? row.name;
  const meta = computerMetaOf(row);

  return {
    key: `computer:${row.id}`,
    origin: 'computer',
    recordId: row.id,
    name: label,
    code: row.name,
    category: 'desktop',
    quantity: 1,
    type: row.disposalType ?? 'scrap',
    reason: row.disposalReason ?? null,
    department: meta ? meta.department : null,
    responsibleId: row.responsibleId,
    responsibleName: meta ? meta.responsibleName : null,
    computerKind: row.kind,
    computerId: row.id,
    computerLabel: label,
    computerMeta: meta,
    partId: null,
    partName: null,
    partMeta: null,
    ...ticketFieldsOf(row.disposalTicketId, ticket),
    canRevert: true,
    ...computerAuditFields(row),
    archive: null,
  };
}

/** Movimentação de descarte do estoque (`part_movements`) vira entrada unificada. */
export function partMovementToDisposalEntry(
  row: PartDisposalRow,
  isSettledByTicket: boolean,
): DisposalEntry {
  const { movement, part, computer, ticket } = row;

  return {
    key: `part:${movement.id}`,
    origin: 'part',
    recordId: movement.id,
    name: part ? part.name : 'Peça do estoque',
    code: part ? partCategoryLabel(part.category) : null,
    category: part ? part.category : null,
    quantity: movement.quantity,
    type: movement.disposalType ?? disposalTypeFromReason(movement.reason),
    reason: movement.note?.trim() || null,
    ...linkedComputerFields(computer, movement.computerId),
    ...linkedPartFields(part, movement.partId, {
      balanceAfter: movement.balanceAfter,
      handledBy: movement.handledBy,
    }),
    ...ticketFieldsOf(movement.ticketId, ticket),
    canRevert: !isSettledByTicket,
    disposedAt: movement.createdAt.toISOString(),
    createdBy: movement.createdBy,
    updatedAt: movement.updatedAt ? movement.updatedAt.toISOString() : null,
    updatedBy: movement.updatedBy ?? null,
    archive: toArchive(movement),
  };
}

/** Item livre (`disposal_items`) vira entrada unificada. */
export function manualItemToDisposalEntry(row: ManualDisposalRow): DisposalEntry {
  const { item, computer, part, ticket } = row;

  return {
    key: `manual:${item.id}`,
    origin: 'manual',
    recordId: item.id,
    name: item.name,
    code: partCategoryLabel(item.category),
    category: item.category,
    quantity: item.quantity,
    type: item.type,
    reason: item.reason ?? null,
    ...linkedComputerFields(computer, item.computerId),
    ...linkedPartFields(part, item.partId),
    ...ticketFieldsOf(item.ticketId, ticket),
    canRevert: true,
    disposedAt: item.createdAt.toISOString(),
    createdBy: item.createdBy,
    updatedAt: item.updatedAt ? item.updatedAt.toISOString() : null,
    updatedBy: item.updatedBy ?? null,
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
  const values: (string | null | undefined)[] = [
    entry.name,
    entry.code,
    entry.reason,
    entry.department,
    entry.responsibleName,
    entry.computerLabel,
    entry.computerMeta?.os,
    entry.computerMeta?.localIp,
    entry.partName,
    entry.ticketProtocol,
    entry.ticketMeta?.requesterName,
    disposalOriginLabel(entry.origin),
    disposalTypeLabel(entry.type),
  ];

  return values.filter((value): value is string => Boolean(value));
}
