import {
  deadlineDaysDiff,
  projectDeadlineStateOf,
  projectDeliverableStatusLabel,
  projectDeliverableStatusTone,
  SCHEDULE_EVENT_CATEGORY_LABELS,
  TIMELINE_EVENT_TYPE_LABELS,
  type ProjectDeadlineState,
  type ProjectDeliverableStatus,
  type TimelineEventType,
} from '@template/shared/domain/software-project.util';
import { TASK_STATUS_LABELS } from '@template/shared/domain/task-flow.util';
import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
import { ticketStatusLabel, ticketStatusTone } from '@template/shared/domain/ticket-status.util';
import {
  type ProjectMapDeliverable,
  type ProjectMapEntry,
  type ProjectMapEvent,
  type ProjectMapSchedule,
  type ProjectMapTask,
  type ProjectMapTicket,
} from '@template/shared/schemas/project-map.schema';

import { type StatusBadgeTone } from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
import { type AzuosCardHue, cardHueFromHex } from '$lib/utils/card-tone.util';

/**
 * PROJEÇÃO LEVE DO MAPA DE PROJETOS — transforma os dados de todos os projetos (entregas, tarefas,
 * chamados, PRs/issues e cronograma) nas duas visões instantâneas para o gestor:
 *
 * 1. **Clusters**: cartões por projeto (ou por faixa de prazo) com progresso, foco atual, alertas
 *    de atraso/bloqueio e rastreio de vínculos ao passar o mouse.
 * 2. **Timeline Fluxo**: matriz de colunas de prazo × raias recolhíveis por projeto, sem canvas
 *    pesado nem renderização de centenas de commits.
 */
export const PROJECT_MAP_MODES = [
  'timeline',
  'tree',
  'constellation',
  'gantt',
  'clusters',
] as const;
export type ProjectMapMode = (typeof PROJECT_MAP_MODES)[number];

export const PROJECT_MAP_STATUS_FILTERS = [
  'all',
  'active',
  'review',
  'blocked',
  'overdue',
  'done',
] as const;
export type ProjectMapStatusFilter = (typeof PROJECT_MAP_STATUS_FILTERS)[number];

export const PROJECT_MAP_GROUP_BY = ['project', 'deadline'] as const;
export type ProjectMapGroupBy = (typeof PROJECT_MAP_GROUP_BY)[number];

export type ProjectMapKind =
  | 'deliverables'
  | 'tasks'
  | 'tickets'
  | 'prs'
  | 'issues'
  | 'schedule'
  | 'releases';

export const PROJECT_MAP_KINDS: readonly ProjectMapKind[] = [
  'deliverables',
  'tasks',
  'tickets',
  'prs',
  'issues',
  'schedule',
  'releases',
];

export const PROJECT_MAP_KIND_TOGGLES: { kind: ProjectMapKind; label: string }[] = [
  { kind: 'deliverables', label: 'Entregas' },
  { kind: 'tasks', label: 'Tarefas' },
  { kind: 'tickets', label: 'Chamados' },
  { kind: 'prs', label: 'Pull requests' },
  { kind: 'issues', label: 'Issues' },
  { kind: 'schedule', label: 'Cronograma' },
  { kind: 'releases', label: 'Releases e merges' },
];

export const PROJECT_MAP_MODE_OPTIONS: { value: ProjectMapMode; label: string }[] = [
  { value: 'timeline', label: 'Timeline Fluxo' },
  { value: 'tree', label: 'Árvore Progressiva' },
  { value: 'constellation', label: 'Constelação' },
  { value: 'gantt', label: 'Roadmap Gantt' },
  { value: 'clusters', label: 'Clusters' },
];

export const PROJECT_MAP_STATUS_OPTIONS: { value: ProjectMapStatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Ativos' },
  { value: 'review', label: 'Revisão' },
  { value: 'blocked', label: 'Bloqueados' },
  { value: 'overdue', label: 'Atrasados' },
  { value: 'done', label: 'Concluídos' },
];

export const PROJECT_MAP_GROUP_OPTIONS: { value: ProjectMapGroupBy; label: string }[] = [
  { value: 'project', label: 'Por projeto' },
  { value: 'deadline', label: 'Por prazo' },
];

export type ProjectMapWorkKind =
  | 'deliverable'
  | 'task'
  | 'ticket'
  | 'schedule'
  | TimelineEventType;

export type ProjectMapWorkStatus = 'active' | 'review' | 'blocked' | 'planned' | 'done';

export type ProjectMapPerson = { id: string | null; name: string };

export type ProjectMapWorkItem = {
  key: string;
  projectId: number;
  projectName: string;
  projectColor: AzuosCardHue;
  kind: ProjectMapWorkKind;
  filterKind: ProjectMapKind;
  kindLabel: string;
  ref: string;
  title: string;
  subtitle: string | null;
  status: ProjectMapWorkStatus;
  statusLabel: string;
  statusTone: StatusBadgeTone;
  startDate: string | null;
  dueDate: string | null;
  eventDate: string | null;
  deadlineState: ProjectDeadlineState;
  deadlineLabel: string | null;
  deadlineTone: StatusBadgeTone;
  person: ProjectMapPerson | null;
  href: string | null;
  isExternal: boolean;
  deliverable: ProjectMapDeliverable | null;
  /** ID real da tarefa quando `kind === 'task'`, para ações diretas (ex.: prazo). */
  taskId: number | null;
  /** Chaves de itens ligados diretamente (ex.: chamado ↔ tarefa ↔ issue ↔ PR). */
  relatedKeys: string[];
};

export type ProjectMapDeadlineBucketKey =
  | 'overdue'
  | 'this_week'
  | 'upcoming'
  | 'no_deadline'
  | 'done';

export type ProjectMapCluster = {
  project: ProjectMapEntry['project'];
  tone: AzuosCardHue;
  done: number;
  total: number;
  percentage: number;
  activeCount: number;
  reviewCount: number;
  blockedCount: number;
  overdueCount: number;
  deadlineState: ProjectDeadlineState;
  deadlineLabel: string | null;
  deadlineTone: StatusBadgeTone;
  items: ProjectMapWorkItem[];
  allItemsCount: number;
  hiddenEvents: number;
};

export type ProjectMapDeadlineGroup = {
  key: ProjectMapDeadlineBucketKey;
  label: string;
  hint: string;
  tone: StatusBadgeTone;
  items: ProjectMapWorkItem[];
};

export type ProjectMapTimelineColumn = {
  key: ProjectMapDeadlineBucketKey;
  label: string;
  hint: string;
  tone: StatusBadgeTone;
  count: number;
};

export type ProjectMapSummary = {
  visible: number;
  total: number;
  active: number;
  review: number;
  blocked: number;
  overdue: number;
  done: number;
};

export type ProjectMapView = {
  clusters: ProjectMapCluster[];
  deadlineGroups: ProjectMapDeadlineGroup[];
  timelineColumns: ProjectMapTimelineColumn[];
  itemsByProjectAndBucket: Record<
    number,
    Record<ProjectMapDeadlineBucketKey, ProjectMapWorkItem[]>
  >;
  summary: ProjectMapSummary;
};

export type ProjectMapViewFilters = {
  kinds: readonly ProjectMapKind[];
  status: ProjectMapStatusFilter;
  urgentOnly?: boolean;
  isCentral?: boolean;
  todayIso?: string;
};

export type ProjectMapShareState = {
  mapMode: ProjectMapMode;
  statusFilter: ProjectMapStatusFilter;
  groupBy: ProjectMapGroupBy;
  projectIds: string[];
  personId: string;
  from: string | null;
  to: string | null;
  search?: string;
};

const COLOR_TO_HUE: Record<string, AzuosCardHue> = {
  blue: 'blue',
  green: 'green',
  amber: 'yellow',
  purple: 'plum',
  rose: 'red',
  indigo: 'steel',
};

const DELIVERABLE_TO_WORK_STATUS: Record<ProjectDeliverableStatus, ProjectMapWorkStatus> = {
  planned: 'planned',
  in_progress: 'active',
  review: 'review',
  blocked: 'blocked',
  done: 'done',
};

const BUCKET_META: Record<
  ProjectMapDeadlineBucketKey,
  { label: string; hint: string; tone: StatusBadgeTone }
> = {
  overdue: { label: 'Atrasados', hint: 'Prazo já venceu', tone: 'danger' },
  this_week: { label: 'Esta semana', hint: 'Hoje ou próximos 7 dias', tone: 'warning' },
  upcoming: { label: 'Próximas entregas', hint: 'Acima de 7 dias', tone: 'info' },
  no_deadline: { label: 'Sem prazo', hint: 'Em fila ou acompanhamento', tone: 'neutral' },
  done: { label: 'Concluídos', hint: 'Entregues recentemente', tone: 'success' },
};

const BUCKET_ORDER: readonly ProjectMapDeadlineBucketKey[] = [
  'overdue',
  'this_week',
  'upcoming',
  'no_deadline',
  'done',
];

const STATUS_SORT_RANK: Record<ProjectMapWorkStatus, number> = {
  blocked: 1,
  active: 2,
  review: 3,
  planned: 4,
  done: 5,
};

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Data local de hoje em formato ISO `YYYY-MM-DD`. */
export function localTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/** Traduz a cor cadastrada no projeto (nome antigo ou hex do seletor) para o sotaque canônico. */
export function projectColorTone(color?: string | null): AzuosCardHue {
  if (!color) return 'blue';
  if (color in COLOR_TO_HUE) return COLOR_TO_HUE[color]!;
  if (color.startsWith('#')) return cardHueFromHex(color);

  return 'blue';
}

/** Formata uma data ISO `YYYY-MM-DD` de forma curta (`dd/mm`) para caber em badges compactos. */
export function formatShortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;

  return `${parts[2]}/${parts[1]}`;
}

/** Rótulo legível de prazo ("Atrasado 2d", "Hoje", "Amanhã", "Em 4d · 05/12", "18/12"). */
export function formatDeadlineLabel(
  dueDate: string | null | undefined,
  state: ProjectDeadlineState,
  todayIso: string,
): string | null {
  if (!dueDate || state === 'none') return null;
  if (state === 'done') return formatShortDate(dueDate);
  if (state === 'today') return 'Hoje';

  const diff = deadlineDaysDiff(dueDate, todayIso);
  if (state === 'overdue') return `Atrasado ${Math.abs(diff)}d`;
  if (diff === 1) return 'Amanhã';
  if (state === 'soon') return `Em ${diff}d · ${formatShortDate(dueDate)}`;

  return formatShortDate(dueDate);
}

export function deadlineToneOf(state: ProjectDeadlineState): StatusBadgeTone {
  if (state === 'overdue') return 'danger';
  if (state === 'today' || state === 'soon') return 'warning';
  if (state === 'done') return 'success';
  if (state === 'upcoming') return 'info';

  return 'neutral';
}

/** Os números de issue que o título cita: "Corrige a tela (#12)", "fixes #12". */
export function issueRefsOf(text: string): number[] {
  return [...text.matchAll(/#(\d+)/g)].map((match) => Number(match[1]));
}

function eventNumberOf(event: ProjectMapEvent): number | null {
  const match = /^#(\d+)$/.exec(event.externalId ?? '');

  return match ? Number(match[1]) : null;
}

function buildDeliverableItem(
  entry: ProjectMapEntry,
  deliverable: ProjectMapDeliverable,
  todayIso: string,
): ProjectMapWorkItem {
  const status = DELIVERABLE_TO_WORK_STATUS[deliverable.status];
  const deadlineState = projectDeadlineStateOf(deliverable.dueDate, status === 'done', todayIso);

  return {
    key: `p:${entry.project.id}:deliverable:${deliverable.id}`,
    projectId: entry.project.id,
    projectName: entry.project.name,
    projectColor: projectColorTone(entry.project.color),
    kind: 'deliverable',
    filterKind: 'deliverables',
    kindLabel: 'Entrega',
    ref: 'Entrega',
    title: deliverable.title,
    subtitle: deliverable.description,
    status,
    statusLabel: projectDeliverableStatusLabel(deliverable.status),
    statusTone: projectDeliverableStatusTone(deliverable.status),
    startDate: null,
    dueDate: deliverable.dueDate,
    eventDate: deliverable.updatedAt ?? null,
    deadlineState,
    deadlineLabel: formatDeadlineLabel(deliverable.dueDate, deadlineState, todayIso),
    deadlineTone: deadlineToneOf(deadlineState),
    person: deliverable.ownerName
      ? { id: deliverable.ownerId ?? null, name: deliverable.ownerName }
      : null,
    href: null,
    isExternal: false,
    deliverable,
    taskId: null,
    relatedKeys: [],
  };
}

function taskStatusOf(status: ProjectMapTask['status']): ProjectMapWorkStatus {
  if (status === 'done') return 'done';

  return 'active';
}

function taskToneOf(status: ProjectMapWorkStatus): StatusBadgeTone {
  if (status === 'done') return 'success';
  if (status === 'blocked') return 'danger';
  if (status === 'active') return 'info';

  return 'neutral';
}

function buildTaskItem(
  entry: ProjectMapEntry,
  task: ProjectMapTask,
  isCentral: boolean,
  todayIso: string,
): ProjectMapWorkItem {
  const status = taskStatusOf(task.status);
  const dueDate = task.dueDate ?? null;
  const deadlineState = projectDeadlineStateOf(dueDate, status === 'done', todayIso);
  const progress =
    task.progress && task.progress.total > 0
      ? `${task.progress.done}/${task.progress.total} etapas`
      : null;

  return {
    key: `p:${entry.project.id}:task:${task.id}`,
    projectId: entry.project.id,
    projectName: entry.project.name,
    projectColor: projectColorTone(entry.project.color),
    kind: 'task',
    filterKind: 'tasks',
    kindLabel: 'Tarefa',
    ref: `Tarefa #${task.id}`,
    title: task.title,
    subtitle: progress,
    status,
    statusLabel: task.stageLabel ?? TASK_STATUS_LABELS[task.status],
    statusTone: taskToneOf(status),
    startDate: task.startDate ?? null,
    dueDate,
    eventDate: null,
    deadlineState,
    deadlineLabel: formatDeadlineLabel(dueDate, deadlineState, todayIso),
    deadlineTone: deadlineToneOf(deadlineState),
    person: task.ownerName ? { id: task.ownerId ?? null, name: task.ownerName } : null,
    href: isCentral ? null : `/system/tasks/${task.id}`,
    isExternal: false,
    deliverable: null,
    taskId: task.id,
    relatedKeys: [],
  };
}

function ticketWorkStatusOf(ticket: ProjectMapTicket): ProjectMapWorkStatus {
  if (ticket.isClosed) return 'done';
  if (ticket.status === 'waiting_requester' || ticket.status === 'waiting_third_party') {
    return 'blocked';
  }
  if (ticket.status === 'in_progress' || ticket.status === 'requester_reply') return 'active';

  return 'planned';
}

function ticketHeadlineOf(description: string): string {
  const clean = description.replace(/\s+/g, ' ').trim();
  if (clean.length <= 88) return clean;

  return `${clean.slice(0, 87)}…`;
}

function buildTicketItem(
  entry: ProjectMapEntry,
  ticket: ProjectMapTicket,
  isCentral: boolean,
): ProjectMapWorkItem {
  const status = ticketWorkStatusOf(ticket);
  const person: ProjectMapPerson | null = ticket.assignee
    ? { id: ticket.assigneeId ?? null, name: ticket.assignee }
    : ticket.requesterName
      ? { id: null, name: ticket.requesterName }
      : null;

  return {
    key: `p:${entry.project.id}:ticket:${ticket.id}`,
    projectId: entry.project.id,
    projectName: entry.project.name,
    projectColor: projectColorTone(entry.project.color),
    kind: 'ticket',
    filterKind: 'tickets',
    kindLabel: 'Chamado',
    ref: formatTicketProtocol(ticket.id),
    title: ticketHeadlineOf(ticket.description),
    subtitle: ticket.requesterName ? `Solicitante: ${ticket.requesterName}` : null,
    status,
    statusLabel: ticketStatusLabel(ticket.status),
    statusTone: ticketStatusTone(ticket.status),
    startDate: ticket.createdAt ? ticket.createdAt.slice(0, 10) : null,
    dueDate: null,
    eventDate: ticket.closedAt ?? ticket.createdAt ?? null,
    deadlineState: status === 'done' ? 'done' : 'none',
    deadlineLabel: null,
    deadlineTone: 'neutral',
    person,
    href: isCentral ? null : `/system/tickets/${ticket.id}`,
    isExternal: false,
    deliverable: null,
    taskId: null,
    relatedKeys: [],
  };
}

function eventFilterKindOf(type: TimelineEventType): ProjectMapKind {
  if (type === 'pr') return 'prs';
  if (type === 'issue') return 'issues';

  return 'releases';
}

function eventWorkMetaOf(event: ProjectMapEvent): {
  status: ProjectMapWorkStatus;
  label: string;
  tone: StatusBadgeTone;
} {
  if (event.type === 'pr' && event.status === 'open') {
    return { status: 'review', label: 'Revisão', tone: 'warning' };
  }
  if (event.type === 'pr' && event.status === 'merged') {
    return { status: 'done', label: 'Juntado', tone: 'success' };
  }
  if (event.type === 'issue' && event.status === 'open') {
    return { status: 'active', label: 'Aberta', tone: 'info' };
  }
  if (event.type === 'issue') {
    return { status: 'done', label: 'Resolvida', tone: 'success' };
  }
  if (event.type === 'pr') {
    return { status: 'done', label: 'Fechado', tone: 'neutral' };
  }

  return { status: 'done', label: 'Entregue', tone: 'success' };
}

function buildEventItem(entry: ProjectMapEntry, event: ProjectMapEvent): ProjectMapWorkItem {
  const meta = eventWorkMetaOf(event);
  const refPrefix = event.type === 'pr' ? 'PR ' : '';
  const ref = event.externalId
    ? `${refPrefix}${event.externalId}`
    : TIMELINE_EVENT_TYPE_LABELS[event.type];

  return {
    key: `p:${entry.project.id}:event:${event.id}`,
    projectId: entry.project.id,
    projectName: entry.project.name,
    projectColor: projectColorTone(entry.project.color),
    kind: event.type,
    filterKind: eventFilterKindOf(event.type),
    kindLabel: TIMELINE_EVENT_TYPE_LABELS[event.type],
    ref,
    title: event.title,
    subtitle: null,
    status: meta.status,
    statusLabel: meta.label,
    statusTone: meta.tone,
    startDate: null,
    dueDate: null,
    eventDate: event.eventDate,
    deadlineState: meta.status === 'done' ? 'done' : 'none',
    deadlineLabel: null,
    deadlineTone: 'neutral',
    person: event.author ? { id: null, name: event.author } : null,
    href: event.url ?? null,
    isExternal: Boolean(event.url),
    deliverable: null,
    taskId: null,
    relatedKeys: [],
  };
}

function buildScheduleItem(
  entry: ProjectMapEntry,
  schedule: ProjectMapSchedule,
  todayIso: string,
): ProjectMapWorkItem {
  const isDone = schedule.kind === 'record' || schedule.date < todayIso;
  const status: ProjectMapWorkStatus = isDone ? 'done' : 'planned';
  const deadlineState = projectDeadlineStateOf(schedule.date, isDone, todayIso);

  return {
    key: `p:${entry.project.id}:schedule:${schedule.id}`,
    projectId: entry.project.id,
    projectName: entry.project.name,
    projectColor: projectColorTone(entry.project.color),
    kind: 'schedule',
    filterKind: 'schedule',
    kindLabel: 'Cronograma',
    ref: schedule.startTime,
    title: schedule.title,
    subtitle: SCHEDULE_EVENT_CATEGORY_LABELS[schedule.category],
    status,
    statusLabel: isDone ? 'Realizado' : 'Agendado',
    statusTone: isDone ? 'success' : 'info',
    startDate: schedule.date,
    dueDate: schedule.date,
    eventDate: null,
    deadlineState,
    deadlineLabel: formatDeadlineLabel(schedule.date, deadlineState, todayIso),
    deadlineTone: deadlineToneOf(deadlineState),
    person: { id: schedule.createdById ?? null, name: schedule.createdByName },
    href: null,
    isExternal: false,
    deliverable: null,
    taskId: null,
    relatedKeys: [],
  };
}

function connectPair(
  byKey: ReadonlyMap<string, ProjectMapWorkItem>,
  keyA: string,
  keyB: string,
): void {
  const itemA = byKey.get(keyA);
  const itemB = byKey.get(keyB);
  if (!itemA || !itemB || keyA === keyB) return;
  if (!itemA.relatedKeys.includes(keyB)) itemA.relatedKeys.push(keyB);
  if (!itemB.relatedKeys.includes(keyA)) itemB.relatedKeys.push(keyA);
}

function issueKeyMapOf(entry: ProjectMapEntry): Map<number, string> {
  const map = new Map<number, string>();
  for (const event of entry.events) {
    if (event.type !== 'issue') continue;
    const number = eventNumberOf(event);
    if (number !== null) map.set(number, `p:${entry.project.id}:event:${event.id}`);
  }

  return map;
}

function connectPullRequestsToIssues(
  entry: ProjectMapEntry,
  byKey: ReadonlyMap<string, ProjectMapWorkItem>,
  issueKeyByNumber: ReadonlyMap<number, string>,
): void {
  const prs = entry.events.filter((event) => event.type === 'pr');
  for (const pr of prs) {
    const prNumber = eventNumberOf(pr);
    const prKey = `p:${entry.project.id}:event:${pr.id}`;
    const refs = issueRefsOf(pr.title).filter((ref) => ref !== prNumber);
    refs.forEach((ref) => {
      const issueKey = issueKeyByNumber.get(ref);
      if (issueKey) connectPair(byKey, prKey, issueKey);
    });
  }
}

/** Liga uma tarefa ao chamado, às entregas e aos itens de cronograma vinculados no projeto. */
function connectTaskLinks(
  projectId: number,
  task: ProjectMapTask,
  byKey: ReadonlyMap<string, ProjectMapWorkItem>,
): void {
  const taskKey = `p:${projectId}:task:${task.id}`;
  if (task.ticketId) {
    connectPair(byKey, taskKey, `p:${projectId}:ticket:${task.ticketId}`);
  }
  for (const deliverableId of task.deliverableIds ?? []) {
    connectPair(byKey, taskKey, `p:${projectId}:deliverable:${deliverableId}`);
  }
  for (const scheduleEventId of task.scheduleEventIds ?? []) {
    connectPair(byKey, taskKey, `p:${projectId}:schedule:${scheduleEventId}`);
  }
}

/** Liga itens relacionados dentro do projeto (chamado ↔ tarefa ↔ entrega/cronograma, issue ↔ chamado, PR ↔ issue). */
function wireRelationships(entry: ProjectMapEntry, items: readonly ProjectMapWorkItem[]): void {
  const byKey = new Map(items.map((item) => [item.key, item]));
  const issueKeyByNumber = issueKeyMapOf(entry);

  for (const ticket of entry.tickets) {
    const issueKey = ticket.githubIssueNumber ? issueKeyByNumber.get(ticket.githubIssueNumber) : undefined;
    if (issueKey) connectPair(byKey, `p:${entry.project.id}:ticket:${ticket.id}`, issueKey);
  }

  for (const task of entry.tasks) {
    connectTaskLinks(entry.project.id, task, byKey);
  }

  connectPullRequestsToIssues(entry, byKey, issueKeyByNumber);
}

function buildEntryItems(
  entry: ProjectMapEntry,
  isCentral: boolean,
  todayIso: string,
): ProjectMapWorkItem[] {
  const items: ProjectMapWorkItem[] = [
    ...(entry.deliverables ?? []).map((item) => buildDeliverableItem(entry, item, todayIso)),
    ...entry.tasks.map((task) => buildTaskItem(entry, task, isCentral, todayIso)),
    ...entry.tickets.map((ticket) => buildTicketItem(entry, ticket, isCentral)),
    ...entry.events.map((event) => buildEventItem(entry, event)),
    ...(entry.schedule ?? []).map((item) => buildScheduleItem(entry, item, todayIso)),
  ];
  wireRelationships(entry, items);

  return items;
}

function matchesStatusFilter(
  item: ProjectMapWorkItem,
  status: ProjectMapStatusFilter,
  urgentOnly: boolean,
): boolean {
  if (urgentOnly && !isUrgentItem(item)) return false;
  if (status === 'all') return true;
  if (status === 'overdue') return item.deadlineState === 'overdue';

  return item.status === status;
}

export function isUrgentItem(item: ProjectMapWorkItem): boolean {
  if (item.status === 'done') return false;

  return (
    item.deadlineState === 'overdue' ||
    item.deadlineState === 'today' ||
    item.deadlineState === 'soon' ||
    item.status === 'blocked'
  );
}

function compareDates(a: string | null, b: string | null): number {
  if (a && b) return a.localeCompare(b);
  if (a) return -1;
  if (b) return 1;

  return 0;
}

function compareItems(a: ProjectMapWorkItem, b: ProjectMapWorkItem): number {
  const overdueDiff = Number(b.deadlineState === 'overdue') - Number(a.deadlineState === 'overdue');
  if (overdueDiff !== 0) return overdueDiff;

  const statusDiff = STATUS_SORT_RANK[a.status] - STATUS_SORT_RANK[b.status];
  if (statusDiff !== 0) return statusDiff;

  const dueDiff = compareDates(a.dueDate, b.dueDate);
  if (dueDiff !== 0) return dueDiff;

  return (
    (b.eventDate ?? '').localeCompare(a.eventDate ?? '') ||
    a.title.localeCompare(b.title, 'pt-BR')
  );
}

export function bucketOfItem(item: ProjectMapWorkItem): ProjectMapDeadlineBucketKey {
  if (item.status === 'done') return 'done';
  if (item.deadlineState === 'overdue') return 'overdue';
  if (item.deadlineState === 'today' || item.deadlineState === 'soon') return 'this_week';
  if (item.deadlineState === 'upcoming') return 'upcoming';

  return 'no_deadline';
}

function emptyBuckets(): Record<ProjectMapDeadlineBucketKey, ProjectMapWorkItem[]> {
  return { overdue: [], this_week: [], upcoming: [], no_deadline: [], done: [] };
}

function clusterOf(
  entry: ProjectMapEntry,
  allKindItems: readonly ProjectMapWorkItem[],
  visibleItems: readonly ProjectMapWorkItem[],
  todayIso: string,
): ProjectMapCluster {
  const done = allKindItems.filter((item) => item.status === 'done').length;
  const total = allKindItems.length;
  const targetDate = entry.project.targetDate ?? null;
  const deadlineState = projectDeadlineStateOf(targetDate, total > 0 && done === total, todayIso);

  return {
    project: entry.project,
    tone: projectColorTone(entry.project.color),
    done,
    total,
    percentage: total > 0 ? Math.round((done / total) * 100) : 0,
    activeCount: allKindItems.filter((item) => item.status === 'active').length,
    reviewCount: allKindItems.filter((item) => item.status === 'review').length,
    blockedCount: allKindItems.filter((item) => item.status === 'blocked').length,
    overdueCount: allKindItems.filter((item) => item.deadlineState === 'overdue').length,
    deadlineState,
    deadlineLabel: formatDeadlineLabel(targetDate, deadlineState, todayIso),
    deadlineTone: deadlineToneOf(deadlineState),
    items: [...visibleItems],
    allItemsCount: total,
    hiddenEvents: entry.hiddenEvents,
  };
}

/** Constrói a projeção completa para Clusters e Timeline Fluxo num único passe linear. */
export function buildProjectMapView(
  entries: readonly ProjectMapEntry[],
  filters: ProjectMapViewFilters,
): ProjectMapView {
  const todayIso = filters.todayIso ?? localTodayIso();
  const allowedKinds = new Set(filters.kinds);
  const urgentOnly = Boolean(filters.urgentOnly);
  const isCentral = Boolean(filters.isCentral);

  const clusters: ProjectMapCluster[] = [];
  const itemsByProjectAndBucket: Record<
    number,
    Record<ProjectMapDeadlineBucketKey, ProjectMapWorkItem[]>
  > = {};
  const globalBuckets = emptyBuckets();
  const summary: ProjectMapSummary = {
    visible: 0,
    total: 0,
    active: 0,
    review: 0,
    blocked: 0,
    overdue: 0,
    done: 0,
  };

  for (const entry of entries) {
    const kindItems = buildEntryItems(entry, isCentral, todayIso).filter((item) =>
      allowedKinds.has(item.filterKind),
    );
    const visibleItems = kindItems
      .filter((item) => matchesStatusFilter(item, filters.status, urgentOnly))
      .sort(compareItems);

    const projectBuckets = emptyBuckets();
    for (const item of visibleItems) {
      const bucket = bucketOfItem(item);
      projectBuckets[bucket].push(item);
      globalBuckets[bucket].push(item);
    }

    summary.total += kindItems.length;
    summary.visible += visibleItems.length;
    summary.active += kindItems.filter((item) => item.status === 'active').length;
    summary.review += kindItems.filter((item) => item.status === 'review').length;
    summary.blocked += kindItems.filter((item) => item.status === 'blocked').length;
    summary.overdue += kindItems.filter((item) => item.deadlineState === 'overdue').length;
    summary.done += kindItems.filter((item) => item.status === 'done').length;

    itemsByProjectAndBucket[entry.project.id] = projectBuckets;
    clusters.push(clusterOf(entry, kindItems, visibleItems, todayIso));
  }

  for (const key of BUCKET_ORDER) globalBuckets[key].sort(compareItems);

  const deadlineGroups: ProjectMapDeadlineGroup[] = BUCKET_ORDER.map((key) => ({
    key,
    ...BUCKET_META[key],
    items: globalBuckets[key],
  }));

  const timelineColumns: ProjectMapTimelineColumn[] = BUCKET_ORDER.map((key) => ({
    key,
    ...BUCKET_META[key],
    count: globalBuckets[key].length,
  }));

  return { clusters, deadlineGroups, timelineColumns, itemsByProjectAndBucket, summary };
}

/** Monta a URL completa com os filtros do mapa para compartilhar em 1 clique com o gestor. */
export function buildProjectMapShareUrl(originAndPath: string, state: ProjectMapShareState): string {
  const params = new URLSearchParams();
  params.set('view', 'map');
  params.set('mapMode', state.mapMode);
  if (state.statusFilter !== 'all') params.set('status', state.statusFilter);
  if (state.groupBy !== 'project') params.set('group', state.groupBy);
  if (state.projectIds.length > 0) params.set('projects', state.projectIds.join(','));
  if (state.personId) params.set('person', state.personId);
  if (state.from) params.set('from', state.from);
  if (state.to) params.set('to', state.to);
  if (state.search?.trim()) params.set('q', state.search.trim());

  return `${originAndPath}?${params.toString()}`;
}

const SHARE_PARAM_KEYS = [
  'view',
  'mapMode',
  'status',
  'group',
  'projects',
  'person',
  'from',
  'to',
  'q',
] as const;

function pickValidEnum<T extends string>(list: readonly T[], value: string | null): T | undefined {
  return value && list.includes(value as T) ? (value as T) : undefined;
}

function parseProjectIdParam(raw: string | null): string[] | undefined {
  if (raw === null) return undefined;

  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => /^\d+$/.test(value));
}

function parseIsoDayParam(raw: string | null): string | undefined {
  return raw && ISO_DAY_RE.test(raw) ? raw : undefined;
}

export type ParsedProjectMapShare = {
  hasShareParams: boolean;
  view?: 'map';
  mapMode?: ProjectMapMode;
  statusFilter?: ProjectMapStatusFilter;
  groupBy?: ProjectMapGroupBy;
  projectIds?: string[];
  personId?: string;
  from?: string | null;
  to?: string | null;
  search?: string;
};

function assignIfDefined<T extends object, K extends keyof T>(
  target: T,
  key: K,
  value: T[K] | undefined,
): void {
  if (value !== undefined) target[key] = value;
}

/** Lê os parâmetros da URL compartilhada (se presentes) sem quebrar quando vierem inválidos. */
export function parseProjectMapShareParams(searchParams: URLSearchParams): ParsedProjectMapShare {
  const hasAny = SHARE_PARAM_KEYS.some((key) =>
    key === 'view' ? searchParams.get('view') === 'map' : searchParams.has(key),
  );
  if (!hasAny) return { hasShareParams: false };

  const out: ParsedProjectMapShare = { hasShareParams: true };
  assignIfDefined(out, 'view', searchParams.get('view') === 'map' ? 'map' : undefined);
  assignIfDefined(out, 'mapMode', pickValidEnum(PROJECT_MAP_MODES, searchParams.get('mapMode')));
  assignIfDefined(
    out,
    'statusFilter',
    pickValidEnum(PROJECT_MAP_STATUS_FILTERS, searchParams.get('status')),
  );
  assignIfDefined(out, 'groupBy', pickValidEnum(PROJECT_MAP_GROUP_BY, searchParams.get('group')));
  assignIfDefined(out, 'projectIds', parseProjectIdParam(searchParams.get('projects')));
  assignIfDefined(out, 'personId', searchParams.get('person')?.trim());
  assignIfDefined(out, 'from', parseIsoDayParam(searchParams.get('from')));
  assignIfDefined(out, 'to', parseIsoDayParam(searchParams.get('to')));
  assignIfDefined(out, 'search', searchParams.get('q') ?? undefined);

  return out;
}
