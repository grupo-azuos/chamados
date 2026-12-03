import { Inject, Injectable } from '@nestjs/common';
import { RUNNING_TICKET_STATUSES } from '@template/shared/domain/ticket-status.util';
import { type SoftwareProjectListQuery } from '@template/shared/schemas/software-project.schema';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { type AnyPgColumn } from 'drizzle-orm/pg-core';

import { archivedCondition, archiveValues } from '../../../lib/db/archive.util';
import { runMaybe, runOne, runQuery } from '../../../lib/db/db-error.util';
import { DB } from '../../../lib/db/db.token';
import { type Database } from '../../../lib/db/db.type';
import {
  softwareProjects,
  type SoftwareProjectInsert,
  type SoftwareProjectRow,
} from '../../../lib/db/schema/software-projects.schema';
import { softwareProjectDeliverables } from '../../../lib/db/schema/software-project-deliverables.schema';
import { softwareScheduleEvents } from '../../../lib/db/schema/software-schedule-events.schema';
import { softwareTimelineEvents } from '../../../lib/db/schema/software-timeline-events.schema';
import { softwareProjectStatuses } from '../../../lib/db/schema/software-project-statuses.schema';
import { taskLinks, taskStages, taskSteps, tasks } from '../../../lib/db/schema/tasks.schema';
import { tickets } from '../../../lib/db/schema/tickets.schema';

export type SoftwareProjectPage = {
  rows: SoftwareProjectRow[];
  total: number;
};

/** O recorte do mapa: o período (dias inclusos) e a pessoa (o id e a conta do GitHub dela). */
export type ProjectMapFilter = {
  from?: string;
  to?: string;
  personId?: string;
  personLogin?: string | null;
};

const DAY_START = (day: string) => new Date(`${day}T00:00:00-03:00`);
const DAY_END = (day: string) => new Date(`${day}T23:59:59.999-03:00`);

function periodOf(column: AnyPgColumn, filter: ProjectMapFilter): SQL[] {
  return [
    ...(filter.from ? [gte(column, DAY_START(filter.from))] : []),
    ...(filter.to ? [lte(column, DAY_END(filter.to))] : []),
  ];
}

/** Do GitHub, o que a pessoa abriu ou fez (pela conta dela); sem conta vinculada, nada. */
function eventFilters(filter: ProjectMapFilter): SQL[] {
  const person = filter.personId
    ? [
        filter.personLogin
          ? sql`lower(${softwareTimelineEvents.author}) = lower(${filter.personLogin})`
          : sql`false`,
      ]
    : [];

  return [...periodOf(softwareTimelineEvents.eventDate, filter), ...person];
}

function ticketFilters(filter: ProjectMapFilter): SQL[] {
  return [
    ...periodOf(tickets.createdAt, filter),
    ...(filter.personId ? [eq(tickets.assigneeId, filter.personId)] : []),
  ];
}

/** A tarefa que toca o período (do início ao prazo) e que é da pessoa. */
function taskFilters(filter: ProjectMapFilter): SQL[] {
  return [
    isNull(tasks.archivedAt),
    ...(filter.to ? [lte(tasks.startDate, filter.to)] : []),
    ...(filter.from ? [gte(sql`coalesce(${tasks.dueDate}, ${tasks.startDate})`, filter.from)] : []),
    ...(filter.personId ? [eq(tasks.ownerId, filter.personId)] : []),
  ];
}

function scheduleFilters(filter: ProjectMapFilter): SQL[] {
  return [
    isNull(softwareScheduleEvents.archivedAt),
    ...(filter.from ? [gte(softwareScheduleEvents.date, filter.from)] : []),
    ...(filter.to ? [lte(softwareScheduleEvents.date, filter.to)] : []),
    ...(filter.personId ? [eq(softwareScheduleEvents.createdById, filter.personId)] : []),
  ];
}

@Injectable()
export class SoftwareProjectsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Une o cadastro com as situações já usadas, sem depender de uma lista fixa ou alterar sistemas antigos. */
  async listStatusNames(): Promise<string[]> {
    const rows = await runQuery(
      this.db.select({ name: softwareProjectStatuses.name }).from(softwareProjectStatuses)
        .union(this.db.select({ name: softwareProjects.status }).from(softwareProjects))
        .orderBy(sql`1`),
      'listar as situações dos sistemas',
    );
    return rows.map((row) => row.name);
  }

  async insertStatus(name: string, createdBy: string): Promise<void> {
    await runQuery(
      this.db.insert(softwareProjectStatuses).values({ name, createdBy }).onConflictDoNothing(),
      'cadastrar a situação do sistema',
    );
  }

  /**
   * Os fatos leves do mapa dos projetos: sistemas, PRs/issues/releases do GitHub, chamados,
   * tarefas (com prazo, etapa e progresso) e compromissos do cronograma — sem dump de commits.
   */
  async mapFacts(ids: number[] | null, filter: ProjectMapFilter = {}) {
    const projects = await runQuery(
      this.db
        .select()
        .from(softwareProjects)
        .where(
          and(
            isNull(softwareProjects.archivedAt),
            ids ? inArray(softwareProjects.id, ids) : undefined,
          ),
        )
        .orderBy(asc(softwareProjects.name)),
      'ler os sistemas do mapa',
    );
    const projectIds = projects.map((project) => project.id);
    if (!projectIds.length) {
      return { projects, events: [], tickets: [], tasks: [], schedule: [] };
    }
    const [events, projectTickets, schedule, deliverableRows] = await Promise.all([
      runQuery(
        this.db
          .select()
          .from(softwareTimelineEvents)
          .where(
            and(inArray(softwareTimelineEvents.projectId, projectIds), ...eventFilters(filter)),
          )
          .orderBy(desc(softwareTimelineEvents.eventDate), desc(softwareTimelineEvents.id)),
        'ler os eventos dos sistemas',
      ),
      runQuery(
        this.db
          .select({
            id: tickets.id,
            projectId: tickets.projectId,
            status: tickets.status,
            priority: tickets.priority,
            requesterName: tickets.requesterName,
            assigneeId: tickets.assigneeId,
            assignee: tickets.assignee,
            description: tickets.description,
            githubIssueNumber: tickets.githubIssueNumber,
            createdAt: tickets.createdAt,
            resolvedAt: tickets.resolvedAt,
          })
          .from(tickets)
          .where(and(inArray(tickets.projectId, projectIds), ...ticketFilters(filter)))
          .orderBy(desc(tickets.id)),
        'ler os chamados dos sistemas',
      ),
      runQuery(
        this.db
          .select()
          .from(softwareScheduleEvents)
          .where(
            and(
              inArray(softwareScheduleEvents.projectId, projectIds),
              ...scheduleFilters(filter),
            ),
          )
          .orderBy(asc(softwareScheduleEvents.date), asc(softwareScheduleEvents.startTime)),
        'ler o cronograma dos sistemas',
      ),
      runQuery(
        this.db
          .select({ id: softwareProjectDeliverables.id })
          .from(softwareProjectDeliverables)
          .where(
            and(
              inArray(softwareProjectDeliverables.projectId, projectIds),
              isNull(softwareProjectDeliverables.archivedAt),
            ),
          ),
        'ler ids das entregas dos sistemas',
      ),
    ]);
    const ticketTasks = await this.loadMapTasks(
      {
        projectIds,
        ticketIds: projectTickets.map((ticket) => ticket.id),
        deliverableIds: deliverableRows.map((row) => row.id),
        scheduleIds: schedule.map((item) => item.id),
      },
      filter,
    );

    return { projects, events, tickets: projectTickets, tasks: ticketTasks, schedule };
  }

  private async loadMapTaskLinks(scope: {
    projectIds: number[];
    deliverableIds: number[];
    scheduleIds: number[];
  }) {
    const conditions: SQL[] = [];
    if (scope.projectIds.length) {
      conditions.push(
        and(eq(taskLinks.kind, 'project'), inArray(taskLinks.targetId, scope.projectIds))!,
      );
    }
    if (scope.deliverableIds.length) {
      conditions.push(
        and(
          eq(taskLinks.kind, 'project_deliverable'),
          inArray(taskLinks.targetId, scope.deliverableIds),
        )!,
      );
    }
    if (scope.scheduleIds.length) {
      conditions.push(
        and(eq(taskLinks.kind, 'schedule_event'), inArray(taskLinks.targetId, scope.scheduleIds))!,
      );
    }
    if (!conditions.length) return [];

    return runQuery(
      this.db
        .select({ taskId: taskLinks.taskId, kind: taskLinks.kind, targetId: taskLinks.targetId })
        .from(taskLinks)
        .where(or(...conditions)),
      'ler vínculos das tarefas no mapa dos sistemas',
    );
  }

  private async loadMapTasks(
    scope: {
      projectIds: number[];
      ticketIds: number[];
      deliverableIds: number[];
      scheduleIds: number[];
    },
    filter: ProjectMapFilter,
  ) {
    const linkRows = await this.loadMapTaskLinks(scope);
    const linkedTaskIds = [...new Set(linkRows.map((row) => row.taskId))];
    const matchers: SQL[] = [];
    if (scope.ticketIds.length) matchers.push(inArray(tasks.ticketId, scope.ticketIds));
    if (linkedTaskIds.length) matchers.push(inArray(tasks.id, linkedTaskIds));
    if (!matchers.length) return [];

    const rows = await runQuery(
      this.db
        .select({
          id: tasks.id,
          title: tasks.title,
          status: tasks.status,
          ticketId: tasks.ticketId,
          startDate: tasks.startDate,
          dueDate: tasks.dueDate,
          ownerId: tasks.ownerId,
          stageLabel: taskStages.label,
        })
        .from(tasks)
        .leftJoin(taskStages, eq(tasks.stageId, taskStages.id))
        .where(and(eq(tasks.area, 'sistema'), or(...matchers), ...taskFilters(filter))),
      'ler as tarefas dos sistemas no mapa',
    );
    const stepCounts = await this.loadTaskStepCounts(rows.map((row) => row.id));
    const grouped = groupMapTaskLinks(linkRows);

    return rows.map((row) => ({
      ...row,
      progress: stepCounts.get(row.id) ?? { done: 0, total: 0 },
      linkedProjectIds: grouped.project.get(row.id) ?? [],
      deliverableIds: grouped.deliverable.get(row.id) ?? [],
      scheduleEventIds: grouped.schedule.get(row.id) ?? [],
    }));
  }

  private async loadTaskStepCounts(
    taskIds: number[],
  ): Promise<Map<number, { done: number; total: number }>> {
    if (taskIds.length === 0) return new Map();
    const rows = await runQuery(
      this.db
        .select({
          taskId: taskSteps.taskId,
          total: sql<number>`count(*)::int`,
          done: sql<number>`count(*) filter (where ${taskSteps.doneAt} is not null)::int`,
        })
        .from(taskSteps)
        .where(inArray(taskSteps.taskId, taskIds))
        .groupBy(taskSteps.taskId),
      'contar etapas das tarefas no mapa',
    );

    return new Map(rows.map((row) => [row.taskId, { done: Number(row.done), total: Number(row.total) }]));
  }

  /** `drill`: o recorte de um clique no painel, já em SQL — mais uma condição E do filtro. */
  async list(query: SoftwareProjectListQuery, drill?: SQL): Promise<SoftwareProjectPage> {
    const where = and(this.buildWhere(query), drill);
    const offset = (query.page - 1) * query.pageSize;

    const [rows, [counted]] = await Promise.all([
      runQuery(
        this.db
          .select()
          .from(softwareProjects)
          .where(where)
          .orderBy(desc(softwareProjects.createdAt), desc(softwareProjects.id))
          .limit(query.pageSize)
          .offset(offset),
        'listar sistemas',
      ),
      runQuery(
        this.db.select({ total: count() }).from(softwareProjects).where(where),
        'contar sistemas',
      ),
    ]);

    return { rows, total: counted?.total ?? rows.length };
  }

  async listAll(): Promise<SoftwareProjectRow[]> {
    return runQuery(
      this.db
        .select()
        .from(softwareProjects)
        .where(isNull(softwareProjects.archivedAt))
        .orderBy(desc(softwareProjects.createdAt)),
      'listar todos os sistemas',
    );
  }

  /** Projetos que podem receber chamados públicos e virar issues no GitHub. */
  async listTicketOptions(): Promise<{ id: number; name: string }[]> {
    return runQuery(
      this.db
        .select({ id: softwareProjects.id, name: softwareProjects.name })
        .from(softwareProjects)
        .where(
          and(
            /* Mantém a indisponibilidade dos legados antigos; situações cadastradas são aceitas. */
            ne(softwareProjects.status, 'deprecated'),
            isNotNull(softwareProjects.githubRepoOwner),
            isNotNull(softwareProjects.githubRepoName),
            isNull(softwareProjects.archivedAt),
          ),
        )
        .orderBy(asc(softwareProjects.name)),
      'listar sistemas para abertura de chamado',
    );
  }

  async isTicketOption(id: number): Promise<boolean> {
    const [project] = await runQuery(
      this.db
        .select({ id: softwareProjects.id })
        .from(softwareProjects)
        .where(
          and(
            eq(softwareProjects.id, id),
            ne(softwareProjects.status, 'deprecated'),
            isNotNull(softwareProjects.githubRepoOwner),
            isNotNull(softwareProjects.githubRepoName),
            isNull(softwareProjects.archivedAt),
          ),
        )
        .limit(1),
      'validar sistema do chamado',
    );

    return Boolean(project);
  }

  async findById(id: number): Promise<SoftwareProjectRow | null> {
    return runMaybe(
      this.db.select().from(softwareProjects).where(eq(softwareProjects.id, id)).limit(1),
      'buscar sistema por id',
    );
  }

  async insert(data: SoftwareProjectInsert): Promise<SoftwareProjectRow> {
    return runOne(this.db.insert(softwareProjects).values(data).returning(), 'cadastrar sistema');
  }

  async update(id: number, data: Partial<SoftwareProjectInsert>): Promise<SoftwareProjectRow> {
    return runOne(
      this.db.update(softwareProjects).set(data).where(eq(softwareProjects.id, id)).returning(),
      'atualizar sistema',
    );
  }

  /** Arquiva (excluir) ou desarquiva (desfazer). O sistema, a linha do tempo e os chamados
   *  ficam. */
  async setArchived(id: number, archived: boolean, actorId: string | null): Promise<void> {
    await runQuery(
      this.db
        .update(softwareProjects)
        .set(archiveValues(archived, actorId))
        .where(eq(softwareProjects.id, id)),
      archived ? 'arquivar sistema' : 'desarquivar sistema',
    );
  }

  /**
   * O ANDAMENTO DOS SISTEMAS para a Central: os em uso, com as issues abertas e o último movimento
   * do GitHub (a data mais nova da timeline). Os chamados abertos vêm de `countOpenTicketsByProject`.
   */
  async supportList() {
    const projects = await runQuery(
      this.db
        .select()
        .from(softwareProjects)
        .where(isNull(softwareProjects.archivedAt))
        .orderBy(asc(softwareProjects.name)),
      'ler os sistemas da Central',
    );
    const ids = projects.map((project) => project.id);
    if (!ids.length) return { projects, activity: [] };
    const activity = await runQuery(
      this.db
        .select({
          projectId: softwareTimelineEvents.projectId,
          openIssues: sql<number>`count(*) filter (where ${softwareTimelineEvents.type} = 'issue' and ${softwareTimelineEvents.status} = 'open')::int`,
          lastAt: sql<Date | null>`max(${softwareTimelineEvents.eventDate})`,
        })
        .from(softwareTimelineEvents)
        .where(inArray(softwareTimelineEvents.projectId, ids))
        .groupBy(softwareTimelineEvents.projectId),
      'ler o andamento dos sistemas',
    );

    return { projects, activity };
  }

  async countOpenTicketsByProject(projectIds: number[]): Promise<Record<number, number>> {
    if (projectIds.length === 0) return {};

    const rows = await runQuery(
      this.db
        .select({
          projectId: tickets.projectId,
          total: count(),
        })
        .from(tickets)
        .where(
          and(
            inArray(tickets.projectId, projectIds),
            /* Do catálogo: um estágio novo em andamento entra sozinho na conta. */
            inArray(tickets.status, [...RUNNING_TICKET_STATUSES]),
          ),
        )
        .groupBy(tickets.projectId),
      'contar chamados abertos por projeto',
    );

    const counts: Record<number, number> = {};
    for (const row of rows) {
      if (row.projectId !== null) {
        counts[row.projectId] = Number(row.total);
      }
    }
    return counts;
  }

  async countPullRequestsByProject(projectIds: number[]): Promise<Record<number, number>> {
    if (projectIds.length === 0) return {};

    const rows = await runQuery(
      this.db
        .select({
          projectId: softwareTimelineEvents.projectId,
          total: count(),
        })
        .from(softwareTimelineEvents)
        .where(
          and(
            inArray(softwareTimelineEvents.projectId, projectIds),
            eq(softwareTimelineEvents.type, 'pr'),
          ),
        )
        .groupBy(softwareTimelineEvents.projectId),
      'contar PRs por projeto',
    );

    const counts: Record<number, number> = {};
    for (const row of rows) {
      counts[row.projectId] = Number(row.total);
    }
    return counts;
  }

  private buildWhere(query: SoftwareProjectListQuery): SQL | undefined {
    const filters: (SQL | undefined)[] = [
      archivedCondition(softwareProjects.archivedAt, query.archived),
    ];

    if (query.status) {
      filters.push(eq(softwareProjects.status, query.status));
    }

    if (query.search) {
      const term = `%${query.search}%`;
      filters.push(
        or(
          ilike(softwareProjects.name, term),
          ilike(softwareProjects.description, term),
          ilike(softwareProjects.repositoryUrl, term),
          ilike(softwareProjects.status, term),
        ),
      );
    }

    return filters.length > 0 ? and(...filters) : undefined;
  }
}

function appendTarget(map: Map<number, number[]>, taskId: number, targetId: number): void {
  const list = map.get(taskId);
  if (list) {
    list.push(targetId);
    return;
  }
  map.set(taskId, [targetId]);
}

function groupMapTaskLinks(rows: readonly { taskId: number; kind: string; targetId: number }[]) {
  const project = new Map<number, number[]>();
  const deliverable = new Map<number, number[]>();
  const schedule = new Map<number, number[]>();
  for (const row of rows) {
    if (row.kind === 'project') appendTarget(project, row.taskId, row.targetId);
    if (row.kind === 'project_deliverable') appendTarget(deliverable, row.taskId, row.targetId);
    if (row.kind === 'schedule_event') appendTarget(schedule, row.taskId, row.targetId);
  }

  return { project, deliverable, schedule };
}
