import { Inject, Injectable } from '@nestjs/common';
import { type TaskListQuery } from '@template/shared/schemas/task.schema';
import { isTaskLinkKindOf, type TaskLinkKind } from '@template/shared/domain/task-flow.util';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

import { archivedCondition, archiveValues } from '../../../lib/db/archive.util';
import { runMaybe, runQuery } from '../../../lib/db/db-error.util';
import { DB } from '../../../lib/db/db.token';
import { type Database, type DatabaseExecutor } from '../../../lib/db/db.type';
import { computers } from '../../../lib/db/schema/computers.schema';
import { softwareProjectDeliverables } from '../../../lib/db/schema/software-project-deliverables.schema';
import { softwareProjects } from '../../../lib/db/schema/software-projects.schema';
import { softwareScheduleEvents } from '../../../lib/db/schema/software-schedule-events.schema';
import {
  history,
  type HistoryInsert,
  type HistoryRow,
} from '../../../lib/db/schema/history.schema';
import { inventoryItems } from '../../../lib/db/schema/inventory-items.schema';
import { maintenanceSchedules } from '../../../lib/db/schema/maintenance-schedules.schema';
import { maintenances } from '../../../lib/db/schema/maintenances.schema';
import { parts } from '../../../lib/db/schema/parts.schema';
import {
  type TaskInsert,
  type TaskLinkRow,
  taskLinks,
  type TaskPersonRow,
  taskPeople,
  type TaskRow,
  type TaskStepRow,
  taskSteps,
  tasks,
  taskStages,
  type TaskStageRow,
} from '../../../lib/db/schema/tasks.schema';
import { ticketStockItems } from '../../../lib/db/schema/ticket-stock-items.schema';
import { tickets } from '../../../lib/db/schema/tickets.schema';

/* Os vínculos que vêm do chamado não têm linha própria: o id é negativo e não colide. */
const STOCK_LINK_OFFSET = 1_000_000;
const MACHINE_LINK_OFFSET = 2_000_000;

type LinkWithLabel = TaskLinkRow & { label: string | null; source: 'task' | 'ticket' };

/** Os da tarefa primeiro; o do chamado só entra se a tarefa ainda não aponta para o mesmo item. */
function mergeLinks(own: LinkWithLabel[], fromTicket: LinkWithLabel[]): LinkWithLabel[] {
  const seen = new Set(own.map((link) => `${link.kind}:${link.targetId}`));
  const extra = fromTicket.filter((link) => {
    const key = `${link.kind}:${link.targetId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return [...own, ...extra];
}

/** O dia de hoje no relógio do escritório, no SQL — o mesmo de `brasiliaClock`. */
const TODAY = sql`(now() at time zone 'America/Sao_Paulo')::date`;

export type TaskRelations = {
  /** A situação própria em que a tarefa está (`null`: a coluna fixa dela). */
  stage: TaskStageRow | null;
  steps: TaskStepRow[];
  /**
   * Os vínculos: os da tarefa (`source: 'task'`) e, na tarefa de chamado, os que vêm DO CHAMADO
   * (`source: 'ticket'`) — o próprio chamado, o que ele usou do estoque e as máquinas para onde foi.
   * Os do chamado não têm linha em `task_links` (id negativo) e não se desvinculam na tarefa.
   */
  links: (TaskLinkRow & { label: string | null; source: 'task' | 'ticket' })[];
  people: TaskPersonRow[];
};

export type TaskWithRelations = TaskRow & TaskRelations;

/** A máquina que pode pedir tarefa de manutenção: agendamento em aberto e última preventiva. */
export type MaintenanceCandidate = {
  computerId: number;
  computerName: string;
  responsibleId: string | null;
  scheduledFor: string | null;
  scheduleNote: string | null;
  lastPreventiveAt: Date | null;
};

/** A linha do tempo mostra as últimas mudanças; o Histórico inteiro mora na tela dele. */
const HISTORY_LIMIT = 100;

@Injectable()
export class TasksRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(
    query: TaskListQuery,
    viewerId: string,
  ): Promise<{ items: TaskWithRelations[]; total: number; overdue: number; dueSoon: number }> {
    const where = and(...this.filtersOf(query, viewerId));
    const offset = (query.page - 1) * query.pageSize;

    const [rows, [totals]] = await Promise.all([
      runQuery(
        this.db
          .select()
          .from(tasks)
          .where(where)
          /* Aberta antes de finalizada; dentro de cada, o prazo mais perto primeiro. */
          .orderBy(
            sql`(${tasks.status} = 'done')`,
            sql`${tasks.dueDate} asc nulls last`,
            desc(tasks.updatedAt),
          )
          .limit(query.pageSize)
          .offset(offset),
        'listar tarefas',
      ),
      runQuery(
        this.db
          .select({
            total: count(),
            overdue: sql<number>`count(*) filter (where ${tasks.status} <> 'done' and ${tasks.dueDate} < ${TODAY})::int`,
            dueSoon: sql<number>`count(*) filter (where ${tasks.status} <> 'done' and ${tasks.dueDate} between ${TODAY} and ${TODAY} + 7)::int`,
          })
          .from(tasks)
          .where(where),
        'contar tarefas',
      ),
    ]);

    return {
      items: await this.withRelations(rows),
      total: totals?.total ?? 0,
      overdue: totals?.overdue ?? 0,
      dueSoon: totals?.dueSoon ?? 0,
    };
  }

  /** A linha do tempo da tarefa: o que o Histórico gravou sobre ela, da mais nova para a mais velha. */
  async historyOf(id: number): Promise<HistoryRow[]> {
    return runQuery(
      this.db
        .select()
        .from(history)
        .where(and(eq(history.targetType, 'tasks'), eq(history.targetId, String(id))))
        .orderBy(desc(history.occurredAt), desc(history.id))
        .limit(HISTORY_LIMIT),
      'ler a linha do tempo da tarefa',
    );
  }

  /** O sistema do chamado da tarefa (e a issue do chamado), para o git dela. */
  async projectOfTicket(ticketId: number) {
    return runMaybe(
      this.db
        .select({
          id: softwareProjects.id,
          name: softwareProjects.name,
          repositoryUrl: softwareProjects.repositoryUrl,
          issueNumber: tickets.githubIssueNumber,
        })
        .from(tickets)
        .innerJoin(softwareProjects, eq(softwareProjects.id, tickets.projectId))
        .where(eq(tickets.id, ticketId))
        .limit(1),
      'ler o sistema do chamado da tarefa',
    );
  }

  async findById(id: number): Promise<TaskWithRelations | null> {
    const row = await runMaybe(
      this.db.select().from(tasks).where(eq(tasks.id, id)).limit(1),
      'ler tarefa',
    );
    if (!row) return null;
    const [full] = await this.withRelations([row]);

    return full ?? null;
  }

  async insert(
    task: TaskInsert,
    extras: {
      steps: readonly string[];
      links: readonly { kind: TaskLinkKind; targetId: number }[];
      peopleIds: readonly string[];
    },
    executor: DatabaseExecutor = this.db,
  ): Promise<TaskRow> {
    const [row] = await runQuery(executor.insert(tasks).values(task).returning(), 'gravar tarefa');
    if (!row) throw new Error('A tarefa não foi gravada.');

    if (extras.steps.length) {
      await runQuery(
        executor
          .insert(taskSteps)
          .values(extras.steps.map((label, position) => ({ taskId: row.id, label, position }))),
        'gravar etapas da tarefa',
      );
    }
    await this.addLinks(row.id, extras.links, task.createdBy, executor);
    await this.replacePeople(row.id, extras.peopleIds, executor);

    return row;
  }

  async update(
    id: number,
    change: Partial<TaskInsert>,
    executor: DatabaseExecutor = this.db,
  ): Promise<void> {
    await runQuery(
      executor
        .update(tasks)
        .set({ ...change, updatedAt: new Date() })
        .where(eq(tasks.id, id)),
      'alterar tarefa',
    );
  }

  /** Arquiva (com quem) ou desarquiva a tarefa. */
  async setArchived(id: number, archived: boolean, actor: string): Promise<void> {
    await runQuery(
      this.db
        .update(tasks)
        .set({ ...archiveValues(archived, actor), updatedAt: new Date(), updatedBy: actor })
        .where(eq(tasks.id, id)),
      archived ? 'arquivar tarefa' : 'desarquivar tarefa',
    );
  }

  async replacePeople(
    taskId: number,
    personIds: readonly string[],
    executor: DatabaseExecutor = this.db,
  ): Promise<void> {
    await runQuery(
      executor.delete(taskPeople).where(eq(taskPeople.taskId, taskId)),
      'limpar participantes',
    );
    if (!personIds.length) return;
    await runQuery(
      executor.insert(taskPeople).values(personIds.map((personId) => ({ taskId, personId }))),
      'gravar participantes',
    );
  }

  /**
   * Regrava o checklist mantendo as etapas que já existem (pelo `id`) — e com elas o "feito por
   * quem e quando". Etapa que sumiu da lista é apagada.
   */
  async saveSteps(
    taskId: number,
    steps: readonly { id?: number; label: string }[],
    executor: DatabaseExecutor = this.db,
  ): Promise<void> {
    const keep = steps.flatMap((step) => (step.id ? [step.id] : []));
    await runQuery(
      executor.delete(taskSteps).where(
        and(
          eq(taskSteps.taskId, taskId),
          keep.length
            ? sql`${taskSteps.id} not in (${sql.join(
                keep.map((id) => sql`${id}`),
                sql`, `,
              )})`
            : undefined,
        ),
      ),
      'apagar etapas',
    );
    for (const [position, step] of steps.entries()) {
      if (step.id) {
        await runQuery(
          executor
            .update(taskSteps)
            .set({ label: step.label, position })
            .where(and(eq(taskSteps.id, step.id), eq(taskSteps.taskId, taskId))),
          'alterar etapa',
        );
      } else {
        await runQuery(
          executor.insert(taskSteps).values({ taskId, label: step.label, position }),
          'gravar etapa',
        );
      }
    }
  }

  async setStepDone(
    taskId: number,
    stepId: number,
    doneBy: string | null,
    executor: DatabaseExecutor = this.db,
  ): Promise<boolean> {
    const result = await runQuery(
      executor
        .update(taskSteps)
        .set(doneBy ? { doneAt: new Date(), doneBy } : { doneAt: null, doneBy: null })
        .where(and(eq(taskSteps.id, stepId), eq(taskSteps.taskId, taskId)))
        .returning({ id: taskSteps.id }),
      'marcar etapa',
    );

    return result.length > 0;
  }

  /** Marca, de uma vez, as etapas que ainda faltavam — a manutenção registrada fez todas. */
  async markAllStepsDone(
    taskId: number,
    doneBy: string,
    executor: DatabaseExecutor = this.db,
  ): Promise<void> {
    await runQuery(
      executor
        .update(taskSteps)
        .set({ doneAt: new Date(), doneBy })
        .where(and(eq(taskSteps.taskId, taskId), isNull(taskSteps.doneAt))),
      'marcar as etapas da tarefa',
    );
  }

  /**
   * Uma linha na linha do tempo da tarefa, escrita por quem muda a tarefa FORA de uma rota dela
   * (a manutenção registrada) — o interceptor do Histórico só vê a rota que foi chamada.
   */
  async recordHistory(entry: HistoryInsert, executor: DatabaseExecutor = this.db): Promise<void> {
    await runQuery(executor.insert(history).values(entry), 'gravar a linha do tempo da tarefa');
  }

  async stepsOf(taskId: number, executor: DatabaseExecutor = this.db): Promise<TaskStepRow[]> {
    return runQuery(
      executor
        .select()
        .from(taskSteps)
        .where(eq(taskSteps.taskId, taskId))
        .orderBy(asc(taskSteps.position)),
      'ler etapas',
    );
  }

  async addLinks(
    taskId: number,
    links: readonly { kind: TaskLinkKind; targetId: number }[],
    createdBy: string,
    executor: DatabaseExecutor = this.db,
  ): Promise<void> {
    if (!links.length) return;
    await runQuery(
      executor
        .insert(taskLinks)
        .values(links.map((link) => ({ taskId, ...link, createdBy })))
        .onConflictDoNothing(),
      'gravar vínculos da tarefa',
    );
  }

  async removeLink(taskId: number, linkId: number): Promise<boolean> {
    const result = await runQuery(
      this.db
        .delete(taskLinks)
        .where(and(eq(taskLinks.id, linkId), eq(taskLinks.taskId, taskId)))
        .returning({ id: taskLinks.id }),
      'tirar vínculo da tarefa',
    );

    return result.length > 0;
  }

  /** Os alvos que existem de verdade, por tipo — vínculo para o nada não entra. */
  async existingTargets(kind: TaskLinkKind, ids: readonly number[]): Promise<Set<number>> {
    if (!ids.length) return new Set();
    const table = {
      ticket: tickets,
      computer: computers,
      part: parts,
      inventory_item: inventoryItems,
      schedule_event: softwareScheduleEvents,
      project: softwareProjects,
      project_deliverable: softwareProjectDeliverables,
    }[kind];
    const rows = await runQuery(
      this.db
        .select({ id: table.id })
        .from(table)
        .where(inArray(table.id, [...ids])),
      'conferir vínculos da tarefa',
    );

    return new Set(rows.map((row) => row.id));
  }

  // ── Origens automáticas ────────────────────────────────────────────────────────────────────

  async findByTicket(
    ticketId: number,
    executor: DatabaseExecutor = this.db,
  ): Promise<TaskRow | null> {
    return runMaybe(
      executor.select().from(tasks).where(eq(tasks.ticketId, ticketId)).limit(1),
      'tarefa do chamado',
    );
  }

  async findOpenMaintenance(computerId: number): Promise<TaskRow | null> {
    return runMaybe(
      this.db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.origin, 'maintenance'),
            eq(tasks.computerId, computerId),
            sql`${tasks.status} <> 'done'`,
          ),
        )
        .limit(1),
      'tarefa de manutenção da máquina',
    );
  }

  /** As máquinas em uso, com o agendamento em aberto e a última preventiva (ou corretiva). */
  async maintenanceCandidates(computerId?: number): Promise<MaintenanceCandidate[]> {
    const rows = await runQuery(
      this.db
        .select({
          computerId: computers.id,
          computerName: sql<string>`coalesce(${computers.displayName}, ${computers.name})`,
          responsibleId: computers.responsibleId,
          scheduledFor: maintenanceSchedules.scheduledFor,
          scheduleNote: maintenanceSchedules.note,
          lastPreventiveAt: sql<string | null>`(
            select max(m.performed_at) from ${maintenances} m
            where m.computer_id = ${computers.id}
              and m.type in ('preventive', 'corrective')
              and m.archived_at is null
          )`,
        })
        .from(computers)
        .leftJoin(
          maintenanceSchedules,
          and(
            eq(maintenanceSchedules.computerId, computers.id),
            isNull(maintenanceSchedules.archivedAt),
          ),
        )
        .where(
          and(
            eq(computers.isArchived, false),
            isNull(computers.disposedAt),
            computerId ? eq(computers.id, computerId) : undefined,
          ),
        ),
      'máquinas para tarefas de manutenção',
    );

    return rows.map((row) => ({
      ...row,
      lastPreventiveAt: row.lastPreventiveAt ? new Date(row.lastPreventiveAt) : null,
    }));
  }

  // ── Leitura dos vínculos e da página ───────────────────────────────────────────────────────

  private async withRelations(rows: readonly TaskRow[]): Promise<TaskWithRelations[]> {
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    const stageIds = [...new Set(rows.flatMap((row) => (row.stageId ? [row.stageId] : [])))];
    const [stages, steps, links, people] = await Promise.all([
      stageIds.length
        ? runQuery(
            this.db.select().from(taskStages).where(inArray(taskStages.id, stageIds)),
            'ler situações',
          )
        : Promise.resolve([] as TaskStageRow[]),
      runQuery(
        this.db
          .select()
          .from(taskSteps)
          .where(inArray(taskSteps.taskId, ids))
          .orderBy(asc(taskSteps.position)),
        'ler etapas',
      ),
      runQuery(
        this.db
          .select()
          .from(taskLinks)
          .where(inArray(taskLinks.taskId, ids))
          .orderBy(asc(taskLinks.id)),
        'ler vínculos',
      ),
      runQuery(
        this.db.select().from(taskPeople).where(inArray(taskPeople.taskId, ids)),
        'ler participantes',
      ),
    ]);
    const fromTickets = await this.ticketLinksOf(rows);
    const labels = await this.labelsOf([...links, ...fromTickets.map((derived) => derived.link)]);
    const labelOf = (link: TaskLinkRow, own: string | null = null) =>
      own ?? labels.get(`${link.kind}:${link.targetId}`) ?? null;

    return rows.map((row) => ({
      ...row,
      stage: stages.find((stage) => stage.id === row.stageId) ?? null,
      steps: steps.filter((step) => step.taskId === row.id),
      links: mergeLinks(
        links
          .filter((link) => link.taskId === row.id)
          .map((link) => ({ ...link, label: labelOf(link), source: 'task' as const })),
        /* Do chamado, só o que o módulo da tarefa tem: em Sistema, a máquina e o estoque do
           chamado não aparecem (Sistema não tem computador nem peça). */
        fromTickets
          .filter(
            (derived) =>
              derived.link.taskId === row.id && isTaskLinkKindOf(row.area, derived.link.kind),
          )
          .map((derived) => ({
            ...derived.link,
            label: labelOf(derived.link, derived.label),
            source: 'ticket' as const,
          })),
      ),
      people: people.filter((person) => person.taskId === row.id),
    }));
  }

  /**
   * O QUE VEM DO CHAMADO, na tarefa de chamado: o chamado, cada peça e item que ele usou do estoque
   * ("Monitor 24 × 2") e as máquinas para onde foram. Tirado do estoque arquivado não conta.
   */
  private async ticketLinksOf(
    rows: readonly TaskRow[],
  ): Promise<{ link: TaskLinkRow; label: string | null }[]> {
    const byTicket = new Map(
      rows.flatMap((row) => (row.ticketId ? [[row.ticketId, row] as const] : [])),
    );
    if (!byTicket.size) return [];
    const items = await runQuery(
      this.db
        .select()
        .from(ticketStockItems)
        .where(
          and(
            inArray(ticketStockItems.ticketId, [...byTicket.keys()]),
            isNull(ticketStockItems.archivedAt),
          ),
        )
        .orderBy(asc(ticketStockItems.id)),
      'ler o estoque usado nos chamados',
    );
    const derived: { link: TaskLinkRow; label: string | null }[] = [];
    const add = (
      row: TaskRow,
      kind: TaskLinkKind,
      targetId: number,
      id: number,
      label: string | null = null,
    ) =>
      derived.push({
        link: { id, taskId: row.id, kind, targetId, createdAt: row.createdAt, createdBy: 'system' },
        label,
      });

    for (const [ticketId, row] of byTicket) add(row, 'ticket', ticketId, -ticketId);
    for (const item of items) {
      const row = byTicket.get(item.ticketId)!;
      const kind: TaskLinkKind = item.partId ? 'part' : 'inventory_item';
      const targetId = item.partId ?? item.inventoryItemId;
      if (targetId)
        add(
          row,
          kind,
          targetId,
          -(STOCK_LINK_OFFSET + item.id),
          `${item.itemName} × ${item.quantity}`,
        );
      if (item.computerId) add(row, 'computer', item.computerId, -(MACHINE_LINK_OFFSET + item.id));
    }

    return derived;
  }

  /** O nome de cada vinculado, lido na hora: "CH-0056", "Computador 02", a peça, o item. */
  private async labelsOf(links: readonly TaskLinkRow[]): Promise<Map<string, string>> {
    const idsOf = (kind: TaskLinkKind) => [
      ...new Set(links.filter((link) => link.kind === kind).map((link) => link.targetId)),
    ];
    const labels = new Map<string, string>();
    const load = async (
      kind: TaskLinkKind,
      query: () => Promise<{ id: number; label: string }[]>,
    ) => {
      if (!idsOf(kind).length) return;
      for (const row of await query()) labels.set(`${kind}:${row.id}`, row.label);
    };

    await Promise.all([
      load('ticket', () =>
        runQuery(
          this.db
            .select({
              id: tickets.id,
              label: sql<string>`'CH-' || lpad(${tickets.id}::text, 4, '0')`,
            })
            .from(tickets)
            .where(inArray(tickets.id, idsOf('ticket'))),
          'nome dos chamados vinculados',
        ),
      ),
      load('computer', () =>
        runQuery(
          this.db
            .select({
              id: computers.id,
              label: sql<string>`coalesce(${computers.displayName}, ${computers.name})`,
            })
            .from(computers)
            .where(inArray(computers.id, idsOf('computer'))),
          'nome dos computadores vinculados',
        ),
      ),
      load('part', () =>
        runQuery(
          this.db
            .select({ id: parts.id, label: parts.name })
            .from(parts)
            .where(inArray(parts.id, idsOf('part'))),
          'nome das peças vinculadas',
        ),
      ),
      load('inventory_item', () =>
        runQuery(
          this.db
            .select({ id: inventoryItems.id, label: inventoryItems.name })
            .from(inventoryItems)
            .where(inArray(inventoryItems.id, idsOf('inventory_item'))),
          'nome dos itens vinculados',
        ),
      ),
      load('schedule_event', () =>
        runQuery(
          this.db
            .select({
              id: softwareScheduleEvents.id,
              label: sql<string>`${softwareScheduleEvents.title} || ' · ' || to_char(${softwareScheduleEvents.date}::date, 'DD/MM/YYYY')`,
            })
            .from(softwareScheduleEvents)
            .where(inArray(softwareScheduleEvents.id, idsOf('schedule_event'))),
          'nome dos itens do cronograma vinculados',
        ),
      ),
      load('project', () =>
        runQuery(
          this.db
            .select({ id: softwareProjects.id, label: softwareProjects.name })
            .from(softwareProjects)
            .where(inArray(softwareProjects.id, idsOf('project'))),
          'nome dos projetos vinculados',
        ),
      ),
      load('project_deliverable', () =>
        runQuery(
          this.db
            .select({
              id: softwareProjectDeliverables.id,
              label: sql<string>`${softwareProjects.name} || ' · ' || ${softwareProjectDeliverables.title}`,
            })
            .from(softwareProjectDeliverables)
            .innerJoin(
              softwareProjects,
              eq(softwareProjects.id, softwareProjectDeliverables.projectId),
            )
            .where(inArray(softwareProjectDeliverables.id, idsOf('project_deliverable'))),
          'nome das entregas de projeto vinculadas',
        ),
      ),
    ]);

    return labels;
  }

  private filtersOf(query: TaskListQuery, viewerId: string): SQL[] {
    const filters: SQL[] = [eq(tasks.area, query.area)];
    const archived = archivedCondition(tasks.archivedAt, query.archived ?? 'hide');
    if (archived) filters.push(archived);
    if (query.status) filters.push(eq(tasks.status, query.status));
    if (query.origin) filters.push(eq(tasks.origin, query.origin));
    if (query.stageId) filters.push(eq(tasks.stageId, query.stageId));
    if (query.ownerId) filters.push(eq(tasks.ownerId, query.ownerId));
    if (query.mine) filters.push(this.mineFilter(viewerId));
    if (query.linkKind && query.linkId) filters.push(this.linkFilter(query.linkKind, query.linkId));

    return [...filters, ...textAndDateFilters(query)];
  }

  /** Dono ou participante. */
  private mineFilter(viewerId: string): SQL {
    return or(
      eq(tasks.ownerId, viewerId),
      exists(
        this.db
          .select({ one: sql`1` })
          .from(taskPeople)
          .where(and(eq(taskPeople.taskId, tasks.id), eq(taskPeople.personId, viewerId))),
      ),
    )!;
  }

  /** Vinculada ao item — ou nascida dele (o chamado da tarefa, a máquina da manutenção). */
  private linkFilter(kind: TaskLinkKind, targetId: number): SQL {
    return or(
      exists(
        this.db
          .select({ one: sql`1` })
          .from(taskLinks)
          .where(
            and(
              eq(taskLinks.taskId, tasks.id),
              eq(taskLinks.kind, kind),
              eq(taskLinks.targetId, targetId),
            ),
          ),
      ),
      kind === 'ticket' ? eq(tasks.ticketId, targetId) : undefined,
      kind === 'computer' ? eq(tasks.computerId, targetId) : undefined,
    )!;
  }
}

function textAndDateFilters(query: TaskListQuery): SQL[] {
  const filters: SQL[] = [];
  if (query.search) {
    const term = `%${query.search}%`;
    filters.push(or(ilike(tasks.title, term), ilike(tasks.description, term))!);
  }
  if (query.overdue) filters.push(sql`${tasks.status} <> 'done' and ${tasks.dueDate} < ${TODAY}`);
  /* O recorte do calendário: a tarefa toca o intervalo entre o início e o prazo. */
  if (query.from)
    filters.push(sql`coalesce(${tasks.dueDate}, ${tasks.startDate}) >= ${query.from}`);
  if (query.to) filters.push(sql`${tasks.startDate} <= ${query.to}`);

  return filters;
}
