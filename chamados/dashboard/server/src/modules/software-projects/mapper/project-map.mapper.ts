import { isClosedTicketStatus } from '@template/shared/domain/ticket-status.util';
import { type TicketPriority, type TicketStatus } from '@template/shared/domain/ticket-status.util';
import { type TaskStatus } from '@template/shared/domain/task-flow.util';
import {
  type ProjectMap,
  type ProjectMapDeliverable,
  type ProjectMapEvent,
  type ProjectMapSchedule,
  type ProjectMapTask,
  type ProjectMapTicket,
  PROJECT_MAP_CLOSED_PER_TYPE,
} from '@template/shared/schemas/project-map.schema';

import { type SoftwareProjectDeliverableRow } from '../../../lib/db/schema/software-project-deliverables.schema';
import { type SoftwareProjectRow } from '../../../lib/db/schema/software-projects.schema';
import { type SoftwareScheduleEventRow } from '../../../lib/db/schema/software-schedule-events.schema';
import { type SoftwareTimelineEventRow } from '../../../lib/db/schema/software-timeline-events.schema';

export type ProjectMapTicketRow = {
  id: number;
  projectId: number | null;
  status: TicketStatus;
  priority?: TicketPriority | null;
  requesterName?: string | null;
  assigneeId?: string | null;
  assignee?: string | null;
  description: string;
  githubIssueNumber: number | null;
  createdAt?: Date | null;
  resolvedAt?: Date | null;
};

export type ProjectMapTaskRow = {
  id: number;
  title: string;
  status: TaskStatus;
  ticketId: number | null;
  startDate?: string | null;
  dueDate?: string | null;
  ownerId?: string | null;
  stageLabel?: string | null;
  progress?: { done: number; total: number };
  linkedProjectIds?: number[];
  deliverableIds?: number[];
  scheduleEventIds?: number[];
};

export type ProjectMapFacts = {
  projects: SoftwareProjectRow[];
  deliverables?: SoftwareProjectDeliverableRow[];
  /** Do mais novo para o mais velho. */
  events: SoftwareTimelineEventRow[];
  tickets: ProjectMapTicketRow[];
  tasks: ProjectMapTaskRow[];
  schedule?: SoftwareScheduleEventRow[];
  /** id do diretório → nome da pessoa (para o responsável de cada tarefa). */
  ownerNames?: ReadonlyMap<string, string>;
};

/**
 * O que entra do sistema: tudo o que está em aberto, e só os `PROJECT_MAP_CLOSED_PER_TYPE` mais
 * recentes do que já fechou, de cada tipo (a lista vem do mais novo para o mais velho).
 */
function toEvent(event: SoftwareTimelineEventRow): ProjectMapEvent {
  return {
    id: event.id,
    type: event.type,
    externalId: event.externalId,
    title: event.title,
    status: event.status,
    url: event.url,
    author: event.authorName ?? event.author,
    eventDate: event.eventDate.toISOString(),
  };
}

function visibleEvents(events: readonly SoftwareTimelineEventRow[]): {
  shown: ProjectMapEvent[];
  hidden: number;
} {
  const closedSeen = new Map<string, number>();
  const isShown = (event: SoftwareTimelineEventRow) => {
    if (event.status === 'open') return true;
    const seen = (closedSeen.get(event.type) ?? 0) + 1;
    closedSeen.set(event.type, seen);

    return seen <= PROJECT_MAP_CLOSED_PER_TYPE;
  };
  const shown = events.filter(isShown);

  return { shown: shown.map(toEvent), hidden: events.length - shown.length };
}

function toTicket(ticket: ProjectMapTicketRow): ProjectMapTicket {
  return {
    id: ticket.id,
    status: ticket.status,
    isClosed: isClosedTicketStatus(ticket.status),
    description: ticket.description,
    githubIssueNumber: ticket.githubIssueNumber,
    priority: ticket.priority ?? null,
    requesterName: ticket.requesterName ?? null,
    assigneeId: ticket.assigneeId ?? null,
    assignee: ticket.assignee ?? null,
    createdAt: ticket.createdAt ? ticket.createdAt.toISOString() : null,
    closedAt: ticket.resolvedAt ? ticket.resolvedAt.toISOString() : null,
  };
}

function matchedIds(ids: readonly number[] | undefined, allowed: ReadonlySet<number>): number[] {
  return (ids ?? []).filter((id) => allowed.has(id));
}

function resolveOwnerName(
  ownerId: string | null | undefined,
  ownerNames: ReadonlyMap<string, string> | undefined,
): string | null {
  if (!ownerId) return null;

  return ownerNames?.get(ownerId) ?? null;
}

function toTask(
  task: ProjectMapTaskRow,
  ownerNames: ReadonlyMap<string, string> | undefined,
  deliverableIds: ReadonlySet<number>,
  scheduleIds: ReadonlySet<number>,
): ProjectMapTask {
  const matchedDeliverables = matchedIds(task.deliverableIds, deliverableIds);
  const matchedSchedule = matchedIds(task.scheduleEventIds, scheduleIds);
  const base: ProjectMapTask = {
    id: task.id,
    title: task.title,
    status: task.status,
    ticketId: task.ticketId,
    startDate: task.startDate ?? null,
    dueDate: task.dueDate ?? null,
    ownerId: task.ownerId ?? null,
    ownerName: resolveOwnerName(task.ownerId, ownerNames),
    stageLabel: task.stageLabel ?? null,
    progress: task.progress,
  };
  if (matchedDeliverables.length > 0) base.deliverableIds = matchedDeliverables;
  if (matchedSchedule.length > 0) base.scheduleEventIds = matchedSchedule;

  return base;
}

function taskBelongsToProject(
  task: ProjectMapTaskRow,
  projectId: number,
  ticketIds: ReadonlySet<number>,
  deliverableIds: ReadonlySet<number>,
  scheduleIds: ReadonlySet<number>,
): boolean {
  if (task.ticketId !== null && ticketIds.has(task.ticketId)) return true;
  if (task.linkedProjectIds?.includes(projectId)) return true;
  if (task.deliverableIds?.some((id) => deliverableIds.has(id))) return true;

  return Boolean(task.scheduleEventIds?.some((id) => scheduleIds.has(id)));
}

function toDeliverable(row: SoftwareProjectDeliverableRow): ProjectMapDeliverable {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    dueDate: row.dueDate ?? null,
    ownerId: row.ownerId ?? null,
    ownerName: row.ownerName ?? null,
    position: row.position,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function toSchedule(row: SoftwareScheduleEventRow): ProjectMapSchedule {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    category: row.category,
    date: row.date,
    startTime: row.startTime,
    endTime: row.endTime,
    createdById: row.createdById ?? null,
    createdByName: row.createdByName ?? row.createdBy,
  };
}

export function toProjectMap(facts: ProjectMapFacts): ProjectMap['entries'] {
  return facts.projects.map((project) => {
    const { shown, hidden } = visibleEvents(
      facts.events.filter((event) => event.projectId === project.id),
    );
    const projectTickets = facts.tickets.filter((ticket) => ticket.projectId === project.id);
    const ticketIds = new Set(projectTickets.map((ticket) => ticket.id));

    const projectDeliverables = (facts.deliverables ?? []).filter(
      (item) => item.projectId === project.id,
    );
    const projectSchedule = (facts.schedule ?? []).filter((item) => item.projectId === project.id);
    const deliverableIds = new Set(projectDeliverables.map((item) => item.id));
    const scheduleIds = new Set(projectSchedule.map((item) => item.id));

    return {
      project: {
        id: project.id,
        name: project.name,
        repositoryUrl: project.repositoryUrl,
        status: project.status,
        color: project.color,
        responsibleId: project.responsibleId ?? null,
        responsibleName: project.responsibleName ?? null,
        targetDate: project.targetDate ?? null,
        currentFocus: project.currentFocus ?? null,
      },
      deliverables: projectDeliverables.map(toDeliverable),
      events: shown,
      hiddenEvents: hidden,
      tickets: projectTickets.map(toTicket),
      tasks: facts.tasks
        .filter((task) =>
          taskBelongsToProject(task, project.id, ticketIds, deliverableIds, scheduleIds),
        )
        .map((task) => toTask(task, facts.ownerNames, deliverableIds, scheduleIds)),
      schedule: projectSchedule.map(toSchedule),
      commits: [],
      branches: [],
      tags: [],
    };
  });
}
