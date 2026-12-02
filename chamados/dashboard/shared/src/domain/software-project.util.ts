/**
 * Domínio dos Sistemas e Projetos de Software.
 *
 * Regras puras para situações, cores e extração de identificadores de repositório GitHub.
 */

/** A situação vem do cadastro; os rótulos abaixo só preservam a leitura dos registros antigos. */
export type SoftwareProjectStatus = string;

export const SOFTWARE_PROJECT_STATUS_LABELS: Record<SoftwareProjectStatus, string> = {
  active: 'Ativo',
  maintenance: 'Manutenção',
  deprecated: 'Legado / Descontinuado',
};

export function softwareProjectStatusLabel(status: SoftwareProjectStatus): string {
  return SOFTWARE_PROJECT_STATUS_LABELS[status] ?? status;
}

export const SOFTWARE_PROJECT_COLORS = [
  'blue',
  'green',
  'amber',
  'purple',
  'rose',
  'indigo',
] as const;
export type SoftwareProjectNamedColor = (typeof SOFTWARE_PROJECT_COLORS)[number];
/** Aceita tanto as cores nomeadas antigas quanto qualquer hex `#rrggbb` escolhido no seletor. */
export type SoftwareProjectColor = string;

export const SOFTWARE_PROJECT_COLOR_HEX: Record<SoftwareProjectNamedColor, string> = {
  blue: '#2563eb',
  green: '#16a34a',
  amber: '#eab308',
  purple: '#7c3aed',
  rose: '#e11d48',
  indigo: '#4f46e5',
};

export const SOFTWARE_PROJECT_COLOR_LABELS: Record<SoftwareProjectNamedColor, string> = {
  blue: 'Azul',
  green: 'Verde',
  amber: 'Amarelo',
  purple: 'Roxo',
  rose: 'Rosa',
  indigo: 'Índigo',
};

const SOFTWARE_PROJECT_HEX_RE = /^#[0-9a-f]{6}$/i;

export function isValidSoftwareProjectColor(value: string): boolean {
  return (
    (SOFTWARE_PROJECT_COLORS as readonly string[]).includes(value) ||
    SOFTWARE_PROJECT_HEX_RE.test(value)
  );
}

/** Converte qualquer cor de projeto (nome antigo ou hex) para um `#rrggbb` minúsculo. */
export function softwareProjectColorHex(color: string | null | undefined): string {
  if (!color) return SOFTWARE_PROJECT_COLOR_HEX.blue;
  if (SOFTWARE_PROJECT_HEX_RE.test(color)) return color.toLowerCase();

  return SOFTWARE_PROJECT_COLOR_HEX[color as SoftwareProjectNamedColor] ?? SOFTWARE_PROJECT_COLOR_HEX.blue;
}

/** Etapas de uma entrega/marco do projeto no acompanhamento visual e de prazos. */
export const PROJECT_DELIVERABLE_STATUSES = [
  'planned',
  'in_progress',
  'review',
  'blocked',
  'done',
] as const;
export type ProjectDeliverableStatus = (typeof PROJECT_DELIVERABLE_STATUSES)[number];

export const PROJECT_DELIVERABLE_STATUS_LABELS: Record<ProjectDeliverableStatus, string> = {
  planned: 'Planejado',
  in_progress: 'Em andamento',
  review: 'Em revisão',
  blocked: 'Bloqueado',
  done: 'Concluído',
};

export const PROJECT_DELIVERABLE_STATUS_TONES: Record<
  ProjectDeliverableStatus,
  'neutral' | 'info' | 'warning' | 'danger' | 'success'
> = {
  planned: 'neutral',
  in_progress: 'info',
  review: 'warning',
  blocked: 'danger',
  done: 'success',
};

export function projectDeliverableStatusLabel(status: ProjectDeliverableStatus): string {
  return PROJECT_DELIVERABLE_STATUS_LABELS[status];
}

export function projectDeliverableStatusTone(
  status: ProjectDeliverableStatus,
): 'neutral' | 'info' | 'warning' | 'danger' | 'success' {
  return PROJECT_DELIVERABLE_STATUS_TONES[status];
}

/** Situação do prazo de um item ou projeto em relação ao dia de hoje (ISO `YYYY-MM-DD`). */
export type ProjectDeadlineState = 'done' | 'none' | 'overdue' | 'today' | 'soon' | 'upcoming';

const DEADLINE_DAY_MS = 24 * 60 * 60 * 1000;
const DEADLINE_SOON_DAYS = 7;

/** Diferença em dias inteiros entre dois dias ISO (`target - today`). */
export function deadlineDaysDiff(targetIso: string, todayIso: string): number {
  const target = Date.parse(`${targetIso}T12:00:00Z`);
  const today = Date.parse(`${todayIso}T12:00:00Z`);
  if (Number.isNaN(target) || Number.isNaN(today)) return 0;

  return Math.round((target - today) / DEADLINE_DAY_MS);
}

/** Classifica o prazo para alertas visuais e agrupamento por urgência. */
export function projectDeadlineStateOf(
  dueDate: string | null | undefined,
  isDone: boolean,
  todayIso: string,
): ProjectDeadlineState {
  if (isDone) return 'done';
  if (!dueDate) return 'none';

  const diff = deadlineDaysDiff(dueDate, todayIso);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff <= DEADLINE_SOON_DAYS) return 'soon';

  return 'upcoming';
}

export const TIMELINE_EVENT_TYPES = ['pr', 'issue', 'merge', 'release', 'deploy', 'maintenance'] as const;
export type TimelineEventType = (typeof TIMELINE_EVENT_TYPES)[number];

export const TIMELINE_EVENT_TYPE_LABELS: Record<TimelineEventType, string> = {
  pr: 'Pull Request',
  issue: 'Issue',
  merge: 'Merge local',
  release: 'Versão / Release',
  deploy: 'Publicação / Deploy',
  maintenance: 'Manutenção Programada',
};

export const TIMELINE_EVENT_STATUSES = ['open', 'merged', 'closed'] as const;
export type TimelineEventStatus = (typeof TIMELINE_EVENT_STATUSES)[number];

export const SCHEDULE_EVENT_CATEGORIES = [
  'standup',
  'deploy',
  'review',
  'maintenance',
  'critical',
  'other',
] as const;
export type ScheduleEventCategory = (typeof SCHEDULE_EVENT_CATEGORIES)[number];

export const SCHEDULE_EVENT_CATEGORY_LABELS: Record<ScheduleEventCategory, string> = {
  standup: 'Reunião Diária / Standup',
  deploy: 'Janela de Deploy',
  review: 'Revisão / Critica de Design',
  maintenance: 'Manutenção Programada',
  critical: 'Incidente Crítico',
  other: 'Geral',
};

/**
 * O que um item da agenda é: um compromisso marcado (com início e fim) ou o registro de algo
 * que já foi feito — "sistema enviado para revisão" —, que só tem o momento em que aconteceu.
 */
export const SCHEDULE_EVENT_KINDS = ['appointment', 'record'] as const;
export type ScheduleEventKind = (typeof SCHEDULE_EVENT_KINDS)[number];

export const SCHEDULE_EVENT_KIND_LABELS: Record<ScheduleEventKind, string> = {
  appointment: 'Compromisso',
  record: 'Registro',
};

export const SCHEDULE_END_TIME_REQUIRED = 'Informe o horário final do compromisso';
export const SCHEDULE_END_BEFORE_START = 'O fim precisa ser depois do início';

/**
 * O que está errado com o fim de um item da agenda, ou `null` se está certo. O registro não
 * tem fim; o compromisso precisa de um, e depois do início — "16:00 às 10:00" não existe.
 * Uma regra só para o formulário, a criação e a alteração na API.
 */
export function scheduleEndTimeError(input: {
  kind: ScheduleEventKind;
  startTime: string;
  endTime?: string | null;
}): string | null {
  if (input.kind === 'record') return null;
  if (!input.endTime) return SCHEDULE_END_TIME_REQUIRED;
  if (input.endTime <= input.startTime) return SCHEDULE_END_BEFORE_START;

  return null;
}

/** O horário como a tela mostra: "16:00 – 17:00" no compromisso, "16:00" no registro. */
export function formatScheduleEventTime(event: {
  startTime: string;
  endTime: string | null;
}): string {
  if (!event.endTime) return event.startTime;

  return `${event.startTime} – ${event.endTime}`;
}

/** Extrai owner e repo a partir de URLs do GitHub ou formato owner/repo. */
export function parseGitHubRepo(input: string): { owner: string; repo: string } | null {
  const clean = input.trim().replace(/\/+$/, '').replace(/\.git$/, '');
  if (!clean) return null;

  // Formato completo: https://github.com/owner/repo ou http://...
  const urlMatch = clean.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)$/i);
  if (urlMatch && urlMatch[1] && urlMatch[2]) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }

  // Formato curto: owner/repo
  const shortMatch = clean.match(/^([^/]+)\/([^/]+)$/);
  if (shortMatch && shortMatch[1] && shortMatch[2]) {
    return { owner: shortMatch[1], repo: shortMatch[2] };
  }

  return null;
}
