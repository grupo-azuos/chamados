import { Inject, Injectable } from '@nestjs/common';
import { disposalTypeLabel } from '@template/shared/domain/disposal.util';
import { disposalReasonLabel } from '@template/shared/domain/inventory-stock.util';
import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
import { isClosedTicketStatus, type TicketStatus } from '@template/shared/domain/ticket-status.util';
import {
  type TraceabilityFacts,
  type TraceabilityTaskRelation,
  type TraceabilityTicketRelation,
} from '@template/shared/domain/traceability-graph.util';
import { and, desc, eq, inArray, isNotNull, isNull, ne, or, type SQL, sql } from 'drizzle-orm';

import { runQuery } from '../../../lib/db/db-error.util';
import { DB } from '../../../lib/db/db.token';
import { type Database } from '../../../lib/db/db.type';
import { computerResponsibleHistory } from '../../../lib/db/schema/computer-responsible-history.schema';
import { computers } from '../../../lib/db/schema/computers.schema';
import { disposalItems } from '../../../lib/db/schema/disposal-items.schema';
import { inventoryItems } from '../../../lib/db/schema/inventory-items.schema';
import { inventoryMovements } from '../../../lib/db/schema/inventory-movements.schema';
import { partMovements } from '../../../lib/db/schema/part-movements.schema';
import { parts } from '../../../lib/db/schema/parts.schema';
import { taskLinks, taskPeople, tasks } from '../../../lib/db/schema/tasks.schema';
import { ticketComputers } from '../../../lib/db/schema/ticket-computers.schema';
import { ticketStockItems } from '../../../lib/db/schema/ticket-stock-items.schema';
import { ticketWatchers } from '../../../lib/db/schema/ticket-watchers.schema';
import { tickets } from '../../../lib/db/schema/tickets.schema';

/** Quantos chamados entram no mapa de UMA máquina — os mais recentes. */
export const MAX_TICKETS_PER_COMPUTER = 30;
/** Quantos chamados entram no mapa de UMA PESSOA ou DEPARTAMENTO (abertos primeiro). */
export const MAX_TICKETS_FOR_GROUP = 60;

export type FactsScope = {
  computerIds: number[];
  /** Responsáveis: todos os períodos, só os atuais, ou só os de uma pessoa. */
  responsibles: 'all' | 'current' | { personId: string };
  /** Chamados: todos (abertos primeiro) ou só os abertos. */
  tickets: 'all' | 'open';
  withParts: boolean;
  withInventory?: boolean;
  withDisposals?: boolean;
  /** Quando o foco é pessoa: busca também vínculos diretos no id/nome dela (sem máquina). */
  person?: { id: string; name: string | null };
  /** Quando o foco é departamento: busca também vínculos diretos no nome do departamento. */
  department?: { id: number; name: string | null };
};

type MachineRecord = TraceabilityFacts['computers'][number] & {
  disposalType: string | null;
};

type RawPartRow = {
  partId: number;
  computerId: number | null;
  ticketId: number | null;
  name: string;
  quantity: number;
  isPending: boolean;
};

type RawTaskRow = {
  id: number;
  computerId: number | null;
  ticketId: number | null;
  title: string;
  relation: TraceabilityTaskRelation;
};

type TicketQueryRow = {
  id: number;
  computerId: number | null;
  linkedComputerId: number | null;
  requesterId: string | null;
  requesterName: string;
  assigneeId: string | null;
  assignee: string | null;
  isWatcher: boolean;
  status: TicketStatus;
  description: string;
};

function normalizedNameOf(name: string | null | undefined): string | null {
  const clean = name?.trim().toLowerCase();

  return clean ? clean : null;
}

function truncateTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();

  return clean.length > 60 ? `${clean.slice(0, 57)}…` : clean;
}

export function resolveComputerId(
  computerId: number | null,
  ticketId: number | null,
  computerSet: ReadonlySet<number>,
  ticketComputersMap: ReadonlyMap<number, number>,
): number | null {
  if (computerId !== null && computerSet.has(computerId)) return computerId;
  if (ticketId !== null) return ticketComputersMap.get(ticketId) ?? null;

  return null;
}

function directOwnerOf(
  computerId: number | null,
  scope: FactsScope,
): { personId: string | null; departmentId: number | null } {
  if (computerId !== null) return { personId: null, departmentId: null };

  return {
    personId: scope.person?.id ?? null,
    departmentId: scope.department?.id ?? null,
  };
}

export function matchesLegacyName(
  storedId: string | null,
  storedName: string | null,
  normPerson: string | null,
): boolean {
  if (!normPerson || storedId !== null || !storedName) return false;

  return storedName.trim().toLowerCase() === normPerson;
}

export function ticketRelationOf(
  row: TicketQueryRow,
  scope: FactsScope,
  normPerson: string | null,
): TraceabilityTicketRelation {
  if (!scope.person) return scope.department ? 'department' : 'computer';
  const personId = scope.person.id;
  if (row.requesterId === personId || matchesLegacyName(row.requesterId, row.requesterName, normPerson)) {
    return 'requester';
  }
  if (row.assigneeId === personId || matchesLegacyName(row.assigneeId, row.assignee, normPerson)) {
    return 'assignee';
  }

  return row.isWatcher ? 'watcher' : 'computer';
}

export function disposalSublabelOf(
  disposalType: string | null,
  reason: string | null,
): string | null {
  if (disposalType) return disposalTypeLabel(disposalType);
  if (reason) return disposalReasonLabel(reason as Parameters<typeof disposalReasonLabel>[0]);

  return null;
}

export function aggregateParts(
  rows: readonly RawPartRow[],
  scope: FactsScope,
  computerSet: ReadonlySet<number>,
  ticketComputersMap: ReadonlyMap<number, number>,
): TraceabilityFacts['parts'] {
  const grouped = new Map<string, TraceabilityFacts['parts'][number]>();
  for (const row of rows) {
    const computerId = resolveComputerId(
      row.computerId,
      row.ticketId,
      computerSet,
      ticketComputersMap,
    );
    const owner = directOwnerOf(computerId, scope);
    if (computerId === null && !owner.personId && owner.departmentId === null) continue;
    const key = `${row.partId}:${computerId ?? owner.personId ?? owner.departmentId}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.quantity += row.quantity;
      existing.isPending = Boolean(existing.isPending) || row.isPending;
      continue;
    }
    grouped.set(key, {
      partId: row.partId,
      computerId,
      ...owner,
      name: row.name,
      quantity: row.quantity,
      isPending: row.isPending,
    });
  }

  return [...grouped.values()];
}

export function mergeInventoryItems(
  owned: NonNullable<TraceabilityFacts['inventoryItems']>,
  reserved: NonNullable<TraceabilityFacts['inventoryItems']>,
): NonNullable<TraceabilityFacts['inventoryItems']> {
  const byId = new Map(owned.map((item) => [item.id, { ...item }]));
  for (const item of reserved) {
    const existing = byId.get(item.id);
    if (existing) {
      existing.isPending = true;
      existing.quantity = (existing.quantity ?? 0) + (item.quantity ?? 1);
      continue;
    }
    byId.set(item.id, item);
  }

  return [...byId.values()];
}

function hasTaskEntry(byKey: ReadonlyMap<string, unknown>, taskId: number): boolean {
  for (const key of byKey.keys()) {
    if (key.startsWith(`${taskId}:`)) return true;
  }

  return false;
}

function toTaskFact(
  row: RawTaskRow,
  scope: FactsScope,
  computerSet: ReadonlySet<number>,
  ticketComputersMap: ReadonlyMap<number, number>,
): TraceabilityFacts['tasks'][number] | null {
  const computerId = resolveComputerId(
    row.computerId,
    row.ticketId,
    computerSet,
    ticketComputersMap,
  );
  const owner = directOwnerOf(computerId, scope);
  if (computerId === null && !owner.personId && owner.departmentId === null) return null;

  return {
    id: row.id,
    computerId,
    ...owner,
    relation: computerId !== null ? 'computer' : row.relation,
    title: row.title,
    isOpen: true,
  };
}

export function mergeTaskRows(
  rows: readonly RawTaskRow[],
  scope: FactsScope,
  computerSet: ReadonlySet<number>,
  ticketComputersMap: ReadonlyMap<number, number>,
): TraceabilityFacts['tasks'] {
  const byKey = new Map<string, TraceabilityFacts['tasks'][number]>();
  for (const row of rows) {
    const entry = toTaskFact(row, scope, computerSet, ticketComputersMap);
    if (!entry) continue;
    if (entry.computerId === null && hasTaskEntry(byKey, entry.id)) continue;
    if (entry.computerId !== null) byKey.delete(`${entry.id}:direct`);
    const key = `${entry.id}:${entry.computerId ?? 'direct'}`;
    if (!byKey.has(key)) byKey.set(key, entry);
  }

  return [...byKey.values()];
}

const EMPTY_FACTS: Omit<TraceabilityFacts, 'departmentName' | 'person'> = {
  computers: [],
  responsibles: [],
  tickets: [],
  parts: [],
  inventoryItems: [],
  disposals: [],
  tasks: [],
};

function ticketComputersMapOf(
  ticketRows: TraceabilityFacts['tickets'],
  computerSet: ReadonlySet<number>,
): Map<number, number> {
  const map = new Map<number, number>();
  for (const ticket of ticketRows) {
    if (ticket.computerId !== null && computerSet.has(ticket.computerId)) {
      map.set(ticket.id, ticket.computerId);
    }
  }

  return map;
}

/** Os fatos do mapa, lidos do banco. Os nomes (departamento, pessoa) entram no service. */
@Injectable()
export class TraceabilityRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async computerIdsOfDepartment(departmentId: number): Promise<number[]> {
    const rows = await runQuery(
      this.db
        .select({ id: computers.id })
        .from(computers)
        .where(and(eq(computers.departmentId, departmentId), eq(computers.isArchived, false))),
      'máquinas do departamento',
    );

    return rows.map((row) => row.id);
  }

  /** Quantas máquinas cada pessoa responde hoje, pelo id. */
  async computersByResponsible(): Promise<Map<string, number>> {
    const rows = await runQuery(
      this.db
        .select({ responsibleId: computers.responsibleId, total: sql<number>`count(*)::int` })
        .from(computers)
        .where(sql`${computers.responsibleId} is not null`)
        .groupBy(computers.responsibleId),
      'máquinas por responsável',
    );

    return new Map(rows.map((row) => [row.responsibleId!, row.total]));
  }

  /** Toda máquina que a pessoa já teve — pelo histórico — ou tem agora (incluindo descartadas). */
  async computerIdsOfPerson(personId: string): Promise<number[]> {
    const [history, current] = await Promise.all([
      runQuery(
        this.db
          .selectDistinct({ id: computerResponsibleHistory.computerId })
          .from(computerResponsibleHistory)
          .where(eq(computerResponsibleHistory.responsibleId, personId)),
        'máquinas que a pessoa teve',
      ),
      runQuery(
        this.db
          .select({ id: computers.id })
          .from(computers)
          .where(eq(computers.responsibleId, personId)),
        'máquinas da pessoa',
      ),
    ]);

    return [...new Set([...history, ...current].map((row) => row.id))];
  }

  async facts(scope: FactsScope): Promise<Omit<TraceabilityFacts, 'departmentName' | 'person'>> {
    const ids = scope.computerIds;
    if (!ids.length && !scope.person && !scope.department) return { ...EMPTY_FACTS };

    const [machines, responsibles, ticketResult, ownedInventory] = await Promise.all([
      this.machinesIfAny(ids),
      this.responsiblesIfAny(ids, scope.responsibles),
      this.tickets(scope),
      scope.withInventory ? this.ownedInventoryItems(scope) : Promise.resolve([]),
    ]);

    const ticketRows = ticketResult.items;
    const computerSet = new Set(machines.map((machine) => machine.id));
    const ticketIds = ticketRows.map((ticket) => ticket.id);
    const ticketComputersMap = ticketComputersMapOf(ticketRows, computerSet);
    const inventoryIds = ownedInventory.map((item) => item.id);

    const [partRows, reservedInventory, disposalRows, taskRows] = await Promise.all([
      scope.withParts
        ? this.parts(scope, ticketIds, computerSet, ticketComputersMap)
        : Promise.resolve([]),
      this.reservedInventoryIfAny(scope, ticketIds),
      scope.withDisposals
        ? this.disposals(scope, machines, ticketIds, inventoryIds, computerSet, ticketComputersMap)
        : Promise.resolve([]),
      this.openTasks(scope, ticketIds, computerSet, ticketComputersMap),
    ]);

    return {
      computers: machines.map(({ disposalType: _unused, ...computer }) => computer),
      responsibles,
      tickets: ticketRows,
      parts: partRows,
      inventoryItems: mergeInventoryItems(ownedInventory, reservedInventory),
      disposals: disposalRows,
      tasks: taskRows,
      hasMoreTickets: ticketResult.hasMore,
    };
  }

  private machinesIfAny(ids: number[]): Promise<MachineRecord[]> {
    return ids.length ? this.machines(ids) : Promise.resolve([]);
  }

  private responsiblesIfAny(
    ids: number[],
    which: FactsScope['responsibles'],
  ): Promise<TraceabilityFacts['responsibles']> {
    return ids.length ? this.responsibles(ids, which) : Promise.resolve([]);
  }

  private reservedInventoryIfAny(
    scope: FactsScope,
    ticketIds: number[],
  ): Promise<NonNullable<TraceabilityFacts['inventoryItems']>> {
    return scope.withInventory && ticketIds.length
      ? this.reservedInventoryItems(scope, ticketIds)
      : Promise.resolve([]);
  }

  private async machines(ids: number[]): Promise<MachineRecord[]> {
    const rows = await runQuery(
      this.db
        .select({
          id: computers.id,
          name: computers.name,
          displayName: computers.displayName,
          departmentId: computers.departmentId,
          disposedAt: computers.disposedAt,
          disposalType: computers.disposalType,
        })
        .from(computers)
        .where(inArray(computers.id, ids)),
      'máquinas do mapa',
    );

    return rows.map((row) => ({
      id: row.id,
      label: row.displayName ?? row.name,
      sublabel: row.displayName ? row.name : null,
      departmentId: row.departmentId,
      isDisposed: row.disposedAt !== null,
      disposalType: row.disposalType,
    }));
  }

  private async responsibles(
    ids: number[],
    which: FactsScope['responsibles'],
  ): Promise<TraceabilityFacts['responsibles']> {
    const filters = [inArray(computerResponsibleHistory.computerId, ids)];
    if (which === 'current') filters.push(isNull(computerResponsibleHistory.endedAt));
    if (typeof which === 'object') {
      filters.push(eq(computerResponsibleHistory.responsibleId, which.personId));
    }
    const [history, current] = await Promise.all([
      runQuery(
        this.db
          .select({
            computerId: computerResponsibleHistory.computerId,
            personId: computerResponsibleHistory.responsibleId,
            isCurrent: sql<boolean>`${computerResponsibleHistory.endedAt} is null`,
          })
          .from(computerResponsibleHistory)
          .where(and(...filters)),
        'responsáveis do mapa',
      ),
      /* O responsável atual pela própria máquina: cobre a que ainda não tem período gravado. */
      runQuery(
        this.db
          .select({ computerId: computers.id, personId: computers.responsibleId })
          .from(computers)
          .where(inArray(computers.id, ids)),
        'responsável atual das máquinas',
      ),
    ]);
    const periods = new Map(
      history.map((row) => [`${row.computerId}:${row.personId}:${row.isCurrent}`, row]),
    );
    for (const row of current) {
      if (!row.personId) continue;
      if (typeof which === 'object' && row.personId !== which.personId) continue;
      periods.set(`${row.computerId}:${row.personId}:true`, {
        computerId: row.computerId,
        personId: row.personId,
        isCurrent: true,
      });
    }

    return [...periods.values()];
  }

  private ticketConditions(scope: FactsScope, normPerson: string | null): SQL[] {
    const conditions: SQL[] = [];
    if (scope.computerIds.length) {
      const linked = this.db
        .select({ ticketId: ticketComputers.ticketId })
        .from(ticketComputers)
        .where(inArray(ticketComputers.computerId, scope.computerIds));
      conditions.push(inArray(tickets.computerId, scope.computerIds), inArray(tickets.id, linked));
    }
    if (scope.person) {
      const watched = this.db
        .select({ ticketId: ticketWatchers.ticketId })
        .from(ticketWatchers)
        .where(and(eq(ticketWatchers.userId, scope.person.id), isNull(ticketWatchers.archivedAt)));
      conditions.push(
        eq(tickets.requesterId, scope.person.id),
        eq(tickets.assigneeId, scope.person.id),
        inArray(tickets.id, watched),
      );
      if (normPerson) {
        conditions.push(
          and(
            isNull(tickets.requesterId),
            sql`lower(btrim(${tickets.requesterName})) = ${normPerson}`,
          )!,
          and(isNull(tickets.assigneeId), sql`lower(btrim(${tickets.assignee})) = ${normPerson}`)!,
        );
      }
    }
    const normDept = normalizedNameOf(scope.department?.name);
    if (normDept) {
      conditions.push(sql`lower(btrim(${tickets.department})) = ${normDept}`);
    }

    return conditions;
  }

  private async tickets(
    scope: FactsScope,
  ): Promise<{ items: TraceabilityFacts['tickets']; hasMore: boolean }> {
    const normPerson = normalizedNameOf(scope.person?.name);
    const conditions = this.ticketConditions(scope, normPerson);
    if (!conditions.length) return { items: [], hasMore: false };

    const ids = scope.computerIds;
    const linkedComputerSql = ids.length
      ? sql<number | null>`(
          select tc.computer_id from ${ticketComputers} tc
          where tc.ticket_id = ${tickets.id} and tc.computer_id in (${sql.join(
            ids.map((id) => sql`${id}`),
            sql`, `,
          )})
          limit 1
        )`
      : sql<number | null>`null`;

    const watcherSql = scope.person
      ? sql<boolean>`exists(
          select 1 from ${ticketWatchers} tw
          where tw.ticket_id = ${tickets.id}
            and tw.user_id = ${scope.person.id}
            and tw.archived_at is null
        )`
      : sql<boolean>`false`;

    const limit =
      scope.person || scope.department
        ? MAX_TICKETS_FOR_GROUP
        : MAX_TICKETS_PER_COMPUTER * Math.max(ids.length, 1);

    /* Busca 1 registro a mais para avisar a tela quando há chamados fora do limite (sem truncar calado). */
    const rows = await runQuery(
      this.db
        .select({
          id: tickets.id,
          computerId: tickets.computerId,
          linkedComputerId: linkedComputerSql,
          requesterId: tickets.requesterId,
          requesterName: tickets.requesterName,
          assigneeId: tickets.assigneeId,
          assignee: tickets.assignee,
          isWatcher: watcherSql,
          status: tickets.status,
          description: tickets.description,
        })
        .from(tickets)
        .where(or(...conditions))
        .orderBy(
          sql`case when ${tickets.status} in ('resolved', 'resolved_with_caveats', 'cancelled') then 1 else 0 end`,
          desc(tickets.createdAt),
        )
        .limit(limit + 1),
      'chamados do mapa',
    );

    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;

    return {
      items: slice.flatMap((row) => this.mapTicketRow(row, scope, normPerson)),
      hasMore,
    };
  }

  private mapTicketRow(
    row: TicketQueryRow,
    scope: FactsScope,
    normPerson: string | null,
  ): TraceabilityFacts['tickets'] {
    const isOpen = !isClosedTicketStatus(row.status);
    if (scope.tickets === 'open' && !isOpen) return [];
    const computerId =
      row.computerId && scope.computerIds.includes(row.computerId)
        ? row.computerId
        : row.linkedComputerId;
    const owner = directOwnerOf(computerId, scope);
    if (computerId === null && !owner.personId && owner.departmentId === null) return [];

    return [
      {
        id: row.id,
        computerId,
        ...owner,
        relation: computerId !== null ? 'computer' : ticketRelationOf(row, scope, normPerson),
        protocol: formatTicketProtocol(row.id),
        title: truncateTitle(row.description),
        isOpen,
      },
    ];
  }

  private async parts(
    scope: FactsScope,
    ticketIds: number[],
    computerSet: ReadonlySet<number>,
    ticketComputersMap: ReadonlyMap<number, number>,
  ): Promise<TraceabilityFacts['parts']> {
    const [settled, pending] = await Promise.all([
      this.partMovementsOut(scope, ticketIds),
      this.pendingTicketParts(scope.computerIds, ticketIds),
    ]);

    return aggregateParts([...settled, ...pending], scope, computerSet, ticketComputersMap);
  }

  private async partMovementsOut(scope: FactsScope, ticketIds: number[]): Promise<RawPartRow[]> {
    const conditions: SQL[] = [];
    if (scope.computerIds.length) conditions.push(inArray(partMovements.computerId, scope.computerIds));
    if (ticketIds.length) conditions.push(inArray(partMovements.ticketId, ticketIds));
    const normPerson = normalizedNameOf(scope.person?.name);
    if (normPerson) {
      conditions.push(sql`lower(btrim(${partMovements.handledBy})) = ${normPerson}`);
    }
    if (!conditions.length) return [];

    const rows = await runQuery(
      this.db
        .select({
          partId: partMovements.partId,
          computerId: partMovements.computerId,
          ticketId: partMovements.ticketId,
          name: parts.name,
          quantity: partMovements.quantity,
        })
        .from(partMovements)
        .innerJoin(parts, eq(parts.id, partMovements.partId))
        .where(
          and(eq(partMovements.type, 'out'), isNull(partMovements.archivedAt), or(...conditions)),
        ),
      'peças retiradas do estoque',
    );

    return rows.map((row) => ({ ...row, isPending: false }));
  }

  private async pendingTicketParts(
    computerIds: number[],
    ticketIds: number[],
  ): Promise<RawPartRow[]> {
    const conditions: SQL[] = [];
    if (computerIds.length) conditions.push(inArray(ticketStockItems.computerId, computerIds));
    if (ticketIds.length) conditions.push(inArray(ticketStockItems.ticketId, ticketIds));
    if (!conditions.length) return [];

    const rows = await runQuery(
      this.db
        .select({
          partId: sql<number>`${ticketStockItems.partId}`,
          computerId: ticketStockItems.computerId,
          ticketId: ticketStockItems.ticketId,
          name: ticketStockItems.itemName,
          quantity: ticketStockItems.quantity,
        })
        .from(ticketStockItems)
        .where(
          and(
            eq(ticketStockItems.direction, 'out'),
            isNull(ticketStockItems.archivedAt),
            isNull(ticketStockItems.settledAt),
            isNotNull(ticketStockItems.partId),
            or(...conditions),
          ),
        ),
      'peças reservadas em chamados',
    );

    return rows.map((row) => ({ ...row, isPending: true }));
  }

  private async ownedInventoryItems(
    scope: FactsScope,
  ): Promise<NonNullable<TraceabilityFacts['inventoryItems']>> {
    const conditions: SQL[] = [];
    if (scope.person) {
      conditions.push(eq(inventoryItems.userId, scope.person.id));
      const normPerson = normalizedNameOf(scope.person.name);
      if (normPerson) {
        conditions.push(
          and(
            isNull(inventoryItems.userId),
            sql`lower(btrim(${inventoryItems.userName})) = ${normPerson}`,
          )!,
        );
      }
    }
    const normDept = normalizedNameOf(scope.department?.name);
    if (normDept) {
      conditions.push(sql`lower(btrim(${inventoryItems.department})) = ${normDept}`);
    }
    if (!conditions.length) return [];

    const rows = await runQuery(
      this.db
        .select({
          id: inventoryItems.id,
          name: inventoryItems.name,
          code: inventoryItems.code,
          location: inventoryItems.location,
        })
        .from(inventoryItems)
        .where(and(isNull(inventoryItems.archivedAt), or(...conditions))),
      'itens de patrimônio vinculados',
    );

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      sublabel: [row.code, row.location].filter(Boolean).join(' · ') || null,
      personId: scope.person?.id ?? null,
      departmentId: scope.department?.id ?? null,
    }));
  }

  private async reservedInventoryItems(
    scope: FactsScope,
    ticketIds: number[],
  ): Promise<NonNullable<TraceabilityFacts['inventoryItems']>> {
    const rows = await runQuery(
      this.db
        .select({
          id: sql<number>`${ticketStockItems.inventoryItemId}`,
          name: ticketStockItems.itemName,
          quantity: ticketStockItems.quantity,
        })
        .from(ticketStockItems)
        .where(
          and(
            eq(ticketStockItems.direction, 'out'),
            isNull(ticketStockItems.archivedAt),
            isNull(ticketStockItems.settledAt),
            isNotNull(ticketStockItems.inventoryItemId),
            inArray(ticketStockItems.ticketId, ticketIds),
          ),
        ),
      'itens do inventário reservados em chamados',
    );

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      sublabel: 'Reservado em chamado',
      personId: scope.person?.id ?? null,
      departmentId: scope.department?.id ?? null,
      quantity: row.quantity,
      isPending: true,
    }));
  }

  private async disposals(
    scope: FactsScope,
    machines: readonly MachineRecord[],
    ticketIds: number[],
    inventoryIds: number[],
    computerSet: ReadonlySet<number>,
    ticketComputersMap: ReadonlyMap<number, number>,
  ): Promise<NonNullable<TraceabilityFacts['disposals']>> {
    const disposedMachines: NonNullable<TraceabilityFacts['disposals']> = machines
      .filter((machine) => machine.isDisposed)
      .map((machine) => ({
        key: `computer:${machine.id}`,
        label: machine.label,
        sublabel: disposalSublabelOf(machine.disposalType, null),
        computerId: machine.id,
      }));

    const [partRows, manualRows, pendingRows, inventoryRows] = await Promise.all([
      this.partDisposals(scope, ticketIds, computerSet, ticketComputersMap),
      this.manualDisposals(scope, ticketIds, computerSet, ticketComputersMap),
      this.pendingTicketDisposals(scope, ticketIds, computerSet, ticketComputersMap),
      inventoryIds.length ? this.inventoryDisposals(scope, inventoryIds) : Promise.resolve([]),
    ]);

    return [...disposedMachines, ...partRows, ...manualRows, ...pendingRows, ...inventoryRows];
  }

  private async partDisposals(
    scope: FactsScope,
    ticketIds: number[],
    computerSet: ReadonlySet<number>,
    ticketComputersMap: ReadonlyMap<number, number>,
  ): Promise<NonNullable<TraceabilityFacts['disposals']>> {
    const conditions: SQL[] = [];
    if (scope.computerIds.length) conditions.push(inArray(partMovements.computerId, scope.computerIds));
    if (ticketIds.length) conditions.push(inArray(partMovements.ticketId, ticketIds));
    const normPerson = normalizedNameOf(scope.person?.name);
    if (normPerson) {
      conditions.push(sql`lower(btrim(${partMovements.handledBy})) = ${normPerson}`);
    }
    if (!conditions.length) return [];

    const rows = await runQuery(
      this.db
        .select({
          id: partMovements.id,
          partName: parts.name,
          quantity: partMovements.quantity,
          disposalType: partMovements.disposalType,
          reason: partMovements.reason,
          computerId: partMovements.computerId,
          ticketId: partMovements.ticketId,
        })
        .from(partMovements)
        .innerJoin(parts, eq(parts.id, partMovements.partId))
        .where(
          and(
            eq(partMovements.type, 'disposal'),
            isNull(partMovements.archivedAt),
            or(...conditions),
          ),
        ),
      'descartes de peças do estoque',
    );

    return rows.map((row) => {
      const computerId = resolveComputerId(
        row.computerId,
        row.ticketId,
        computerSet,
        ticketComputersMap,
      );

      return {
        key: `part:${row.id}`,
        label: row.partName,
        sublabel: disposalSublabelOf(row.disposalType, row.reason),
        computerId,
        ...directOwnerOf(computerId, scope),
        quantity: row.quantity,
      };
    });
  }

  private async manualDisposals(
    scope: FactsScope,
    ticketIds: number[],
    computerSet: ReadonlySet<number>,
    ticketComputersMap: ReadonlyMap<number, number>,
  ): Promise<NonNullable<TraceabilityFacts['disposals']>> {
    const conditions: SQL[] = [];
    if (scope.computerIds.length) conditions.push(inArray(disposalItems.computerId, scope.computerIds));
    if (ticketIds.length) conditions.push(inArray(disposalItems.ticketId, ticketIds));
    if (!conditions.length) return [];

    const rows = await runQuery(
      this.db
        .select({
          id: disposalItems.id,
          name: disposalItems.name,
          type: disposalItems.type,
          quantity: disposalItems.quantity,
          computerId: disposalItems.computerId,
          ticketId: disposalItems.ticketId,
        })
        .from(disposalItems)
        .where(and(isNull(disposalItems.archivedAt), or(...conditions))),
      'itens livres do descarte',
    );

    return rows.map((row) => {
      const computerId = resolveComputerId(
        row.computerId,
        row.ticketId,
        computerSet,
        ticketComputersMap,
      );

      return {
        key: `manual:${row.id}`,
        label: row.name,
        sublabel: disposalSublabelOf(row.type, null),
        computerId,
        ...directOwnerOf(computerId, scope),
        quantity: row.quantity,
      };
    });
  }

  private async pendingTicketDisposals(
    scope: FactsScope,
    ticketIds: number[],
    computerSet: ReadonlySet<number>,
    ticketComputersMap: ReadonlyMap<number, number>,
  ): Promise<NonNullable<TraceabilityFacts['disposals']>> {
    const conditions: SQL[] = [];
    if (scope.computerIds.length) {
      conditions.push(inArray(ticketStockItems.computerId, scope.computerIds));
    }
    if (ticketIds.length) conditions.push(inArray(ticketStockItems.ticketId, ticketIds));
    if (!conditions.length) return [];

    const rows = await runQuery(
      this.db
        .select({
          id: ticketStockItems.id,
          itemName: ticketStockItems.itemName,
          reason: ticketStockItems.reason,
          quantity: ticketStockItems.quantity,
          computerId: ticketStockItems.computerId,
          ticketId: ticketStockItems.ticketId,
        })
        .from(ticketStockItems)
        .where(
          and(
            eq(ticketStockItems.direction, 'disposal'),
            isNull(ticketStockItems.archivedAt),
            isNull(ticketStockItems.settledAt),
            or(...conditions),
          ),
        ),
      'descartes previstos em chamados',
    );

    return rows.map((row) => {
      const computerId = resolveComputerId(
        row.computerId,
        row.ticketId,
        computerSet,
        ticketComputersMap,
      );

      return {
        key: `ticket-stock:${row.id}`,
        label: row.itemName,
        sublabel: disposalSublabelOf(null, row.reason),
        computerId,
        ...directOwnerOf(computerId, scope),
        quantity: row.quantity,
        isPending: true,
        recordId: row.ticketId,
      };
    });
  }

  private async inventoryDisposals(
    scope: FactsScope,
    inventoryIds: number[],
  ): Promise<NonNullable<TraceabilityFacts['disposals']>> {
    const rows = await runQuery(
      this.db
        .select({
          id: inventoryMovements.id,
          itemId: inventoryMovements.itemId,
          itemName: inventoryItems.name,
          reason: inventoryMovements.reason,
          quantity: inventoryMovements.quantity,
        })
        .from(inventoryMovements)
        .innerJoin(inventoryItems, eq(inventoryItems.id, inventoryMovements.itemId))
        .where(
          and(
            eq(inventoryMovements.type, 'disposal'),
            inArray(inventoryMovements.itemId, inventoryIds),
          ),
        ),
      'descartes do inventário vinculados',
    );

    return rows.map((row) => ({
      key: `inventory:${row.id}`,
      label: row.itemName,
      sublabel: disposalSublabelOf(null, row.reason),
      computerId: null,
      personId: scope.person?.id ?? null,
      departmentId: scope.department?.id ?? null,
      quantity: row.quantity,
      recordId: row.itemId,
    }));
  }

  /** As tarefas em aberto que tocam as máquinas, os chamados ou a pessoa do mapa. */
  private async openTasks(
    scope: FactsScope,
    ticketIds: number[],
    computerSet: ReadonlySet<number>,
    ticketComputersMap: ReadonlyMap<number, number>,
  ): Promise<TraceabilityFacts['tasks']> {
    const [byComputer, byTicket, byPerson] = await Promise.all([
      scope.computerIds.length ? this.computerOpenTasks(scope.computerIds) : Promise.resolve([]),
      ticketIds.length ? this.ticketOpenTasks(ticketIds) : Promise.resolve([]),
      scope.person ? this.personOpenTasks(scope.person.id) : Promise.resolve([]),
    ]);

    return mergeTaskRows(
      [...byComputer, ...byTicket, ...byPerson],
      scope,
      computerSet,
      ticketComputersMap,
    );
  }

  private async computerOpenTasks(ids: number[]): Promise<RawTaskRow[]> {
    const [own, linked] = await Promise.all([
      runQuery(
        this.db
          .select({ id: tasks.id, computerId: tasks.computerId, title: tasks.title })
          .from(tasks)
          .where(
            and(
              inArray(tasks.computerId, ids),
              ne(tasks.status, 'done'),
              ne(tasks.origin, 'ticket'),
              isNull(tasks.archivedAt),
            ),
          ),
        'tarefas das máquinas',
      ),
      runQuery(
        this.db
          .select({ id: tasks.id, computerId: taskLinks.targetId, title: tasks.title })
          .from(taskLinks)
          .innerJoin(tasks, eq(tasks.id, taskLinks.taskId))
          .where(
            and(
              eq(taskLinks.kind, 'computer'),
              inArray(taskLinks.targetId, ids),
              ne(tasks.status, 'done'),
              ne(tasks.origin, 'ticket'),
              isNull(tasks.archivedAt),
            ),
          ),
        'tarefas vinculadas às máquinas',
      ),
    ]);

    return [...own, ...linked].map((row) => ({
      ...row,
      ticketId: null,
      relation: 'computer' as const,
    }));
  }

  /** Tarefas manuais/vinculadas aos chamados (ignora o espelho automático `origin = 'ticket'`). */
  private async ticketOpenTasks(ticketIds: number[]): Promise<RawTaskRow[]> {
    const linked = await runQuery(
      this.db
        .select({
          id: tasks.id,
          computerId: tasks.computerId,
          ticketId: taskLinks.targetId,
          title: tasks.title,
        })
        .from(taskLinks)
        .innerJoin(tasks, eq(tasks.id, taskLinks.taskId))
        .where(
          and(
            eq(taskLinks.kind, 'ticket'),
            inArray(taskLinks.targetId, ticketIds),
            ne(tasks.status, 'done'),
            ne(tasks.origin, 'ticket'),
            isNull(tasks.archivedAt),
          ),
        ),
      'tarefas vinculadas aos chamados',
    );

    return linked.map((row) => ({ ...row, relation: 'ticket' as const }));
  }

  private async personOpenTasks(personId: string): Promise<RawTaskRow[]> {
    const [owned, participating] = await Promise.all([
      runQuery(
        this.db
          .select({
            id: tasks.id,
            computerId: tasks.computerId,
            ticketId: tasks.ticketId,
            title: tasks.title,
          })
          .from(tasks)
          .where(
            and(
              eq(tasks.ownerId, personId),
              ne(tasks.status, 'done'),
              ne(tasks.origin, 'ticket'),
              isNull(tasks.archivedAt),
            ),
          ),
        'tarefas da pessoa',
      ),
      runQuery(
        this.db
          .select({
            id: tasks.id,
            computerId: tasks.computerId,
            ticketId: tasks.ticketId,
            title: tasks.title,
          })
          .from(taskPeople)
          .innerJoin(tasks, eq(tasks.id, taskPeople.taskId))
          .where(
            and(
              eq(taskPeople.personId, personId),
              ne(tasks.status, 'done'),
              ne(tasks.origin, 'ticket'),
              isNull(tasks.archivedAt),
            ),
          ),
        'tarefas em que a pessoa participa',
      ),
    ]);

    return [
      ...owned.map((row) => ({ ...row, relation: 'owner' as const })),
      ...participating.map((row) => ({ ...row, relation: 'participant' as const })),
    ];
  }
}
