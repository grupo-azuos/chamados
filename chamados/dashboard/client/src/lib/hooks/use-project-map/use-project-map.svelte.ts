import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import { matchesAdvancedSearch } from '@template/shared/domain/advanced-search.util';
import {
  type ProjectDeliverableStatus,
  projectDeliverableStatusLabel,
} from '@template/shared/domain/software-project.util';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { type ProjectMapEntry } from '@template/shared/schemas/project-map.schema';
import { derived, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { softwareProjectsApi } from '$lib/api/software-projects.api';
import { tasksApi } from '$lib/api/tasks.api';
import { ticketsApi } from '$lib/api/tickets.api';
import { type AzuosPersonPickerPerson } from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { useNotice } from '$lib/hooks/use-notice/use-notice';
import { persistedFilterStore } from '$lib/hooks/use-persisted-filters/use-persisted-filters.svelte';
import { SOFTWARE_PROJECTS_QUERY_KEY } from '$lib/hooks/use-software-project-list/use-software-project-list.svelte';
import { TASKS_QUERY_KEY } from '$lib/hooks/use-task-list/use-task-list.svelte';
import { TICKETS_QUERY_KEY } from '$lib/hooks/use-ticket-list/use-ticket-list.svelte';
import {
  buildProjectMapShareUrl,
  parseProjectMapShareParams,
  PROJECT_MAP_GROUP_BY,
  PROJECT_MAP_MODES,
  PROJECT_MAP_STATUS_FILTERS,
  type ProjectMapGroupBy,
  type ProjectMapMode,
  type ProjectMapStatusFilter,
} from '$lib/utils/project-map.util';

/**
 * O MODEL DO MAPA DOS PROJETOS — guarda as escolhas da visão leve (Clusters ou Timeline Fluxo,
 * filtros de projeto, período, responsável, situação e agrupamento), aplica parâmetros vindos de
 * link compartilhado com o gestor e gera o link pronto em 1 clique. Só consulta a API quando o
 * mapa está aberto.
 */
export const PROJECT_VIEWS = ['cards', 'map'] as const;
export type ProjectView = (typeof PROJECT_VIEWS)[number];

export type ProjectMapPrefs = {
  view: ProjectView;
  mapMode: ProjectMapMode;
  statusFilter: ProjectMapStatusFilter;
  groupBy: ProjectMapGroupBy;
  projectIds: string[];
  from: string | null;
  to: string | null;
  /** A pessoa do filtro (o id); vazio é todo mundo. */
  personId: string;
};

export type ProjectMapModel = {
  data: {
    view: ProjectView;
    mapMode: ProjectMapMode;
    statusFilter: ProjectMapStatusFilter;
    groupBy: ProjectMapGroupBy;
    search: string;
    entries: ProjectMapEntry[];
    projects: { id: number; name: string }[];
    projectIds: string[];
    period: { from: string | null; to: string | null };
    personId: string;
    people: AzuosPersonPickerPerson[];
  };
  state: {
    isLoading: boolean;
    isUpdatingStatus?: boolean;
    isUpdatingDeadline?: boolean;
    error: string | null;
  };
  actions: {
    onSearchChange: (search: string) => void;
    onViewChange: (view: ProjectView) => void;
    onMapModeChange: (mapMode: ProjectMapMode) => void;
    onStatusFilterChange: (statusFilter: ProjectMapStatusFilter) => void;
    onGroupByChange: (groupBy: ProjectMapGroupBy) => void;
    onProjectsChange: (projectIds: string[]) => void;
    onPeriodChange: (period: { from: string | null; to: string | null }) => void;
    onPersonChange: (personId: string) => void;
    onCopyShareLink: () => void;
    onDeliverableStatusChange?: (
      projectId: number,
      deliverableId: number,
      status: ProjectDeliverableStatus,
    ) => void;
    onTaskDueDateChange?: (taskId: number, dueDate: string | null) => void;
  };
};

const DEFAULTS: ProjectMapPrefs = {
  view: 'cards',
  mapMode: 'clusters',
  statusFilter: 'all',
  groupBy: 'project',
  projectIds: [],
  from: null,
  to: null,
  personId: '',
};

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

function projectIdsOf(ids: unknown): string[] {
  return Array.isArray(ids) && ids.every((id) => typeof id === 'string') ? ids : [];
}

function enumOrDefault<T extends string>(
  list: readonly T[],
  value: unknown,
  fallback: T,
): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

/** O salvo vira escolhas bem formadas — ou o padrão, campo a campo. */
export function parseProjectMapPrefs(raw: unknown): ProjectMapPrefs | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as Record<string, unknown>;

  return {
    view: enumOrDefault(PROJECT_VIEWS, value.view, 'cards'),
    mapMode: enumOrDefault(PROJECT_MAP_MODES, value.mapMode, 'clusters'),
    statusFilter: enumOrDefault(PROJECT_MAP_STATUS_FILTERS, value.statusFilter, 'all'),
    groupBy: enumOrDefault(PROJECT_MAP_GROUP_BY, value.groupBy, 'project'),
    projectIds: projectIdsOf(value.projectIds),
    from: isDay(value.from) ? value.from : null,
    to: isDay(value.to) ? value.to : null,
    personId: typeof value.personId === 'string' ? value.personId : '',
  };
}

/** A busca preserva o projeto inteiro e seus vínculos quando encontra os termos nos seus registros. */
export function searchProjectMapEntries(
  entries: ProjectMapEntry[],
  search: string,
): ProjectMapEntry[] {
  return entries.filter((entry) =>
    matchesAdvancedSearch(
      [
        entry.project.name,
        entry.project.repositoryUrl,
        entry.project.currentFocus ?? '',
        entry.project.responsibleName ?? '',
        ...(entry.deliverables ?? []).flatMap((item) => [
          item.title,
          item.description ?? '',
          item.ownerName ?? '',
        ]),
        ...entry.events.flatMap((event) => [event.title, event.externalId, event.author]),
        ...entry.tickets.flatMap((ticket) => [
          ticket.description,
          ticket.assignee ?? '',
          ticket.requesterName ?? '',
        ]),
        ...entry.tasks.flatMap((task) => [
          task.title,
          task.ownerName ?? '',
          task.stageLabel ?? '',
        ]),
        ...(entry.schedule ?? []).flatMap((item) => [item.title, item.createdByName]),
      ],
      search,
    ),
  );
}

function readInitialShareState() {
  if (typeof window === 'undefined') return null;
  const parsed = parseProjectMapShareParams(new URLSearchParams(window.location.search));

  return parsed.hasShareParams ? parsed : null;
}

export function useProjectMapModel(): ProjectMapModel {
  const queryClient = useQueryClient();
  const notice = useNotice();
  const shared = readInitialShareState();
  let search = $state(shared?.search ?? '');

  const prefsStore = persistedFilterStore<ProjectMapPrefs>({
    screen: 'projects-map',
    defaults: DEFAULTS,
    parse: parseProjectMapPrefs,
  });

  /* Link compartilhado pelo gestor tem prioridade sobre o último estado local salvo. */
  if (shared) {
    prefsStore.update((current) => ({
      ...current,
      ...(shared.view ? { view: shared.view } : {}),
      ...(shared.mapMode ? { mapMode: shared.mapMode } : {}),
      ...(shared.statusFilter ? { statusFilter: shared.statusFilter } : {}),
      ...(shared.groupBy ? { groupBy: shared.groupBy } : {}),
      ...(shared.projectIds !== undefined ? { projectIds: shared.projectIds } : {}),
      ...(shared.personId !== undefined ? { personId: shared.personId } : {}),
      ...(shared.from !== undefined ? { from: shared.from } : {}),
      ...(shared.to !== undefined ? { to: shared.to } : {}),
    }));
  }

  const prefs = mirrorStore(prefsStore);
  const active = derived(prefsStore, (current) => current.view === 'map');

  const map = mirrorStore(
    createQuery(
      derived([prefsStore, active], ([current, enabled]) => ({
        queryKey: [
          'software-projects',
          'map',
          current.projectIds,
          current.from,
          current.to,
          current.personId,
        ],
        queryFn: () =>
          softwareProjectsApi.map(current.projectIds, {
            from: current.from,
            to: current.to,
            personId: current.personId,
          }),
        enabled,
      })),
    ),
  );
  const options = mirrorStore(
    createQuery(
      derived(active, (enabled) => ({
        queryKey: ['software-projects', 'map-options'],
        queryFn: () => softwareProjectsApi.list({ page: 1, pageSize: MAX_PAGE_SIZE }),
        enabled,
        staleTime: 60_000,
      })),
    ),
  );

  /* Só quem atende o módulo Sistema (admins de Sistema + super-admins), igual a Chamados. */
  const people = mirrorStore(
    createQuery(
      writable({
        queryKey: [...TICKETS_QUERY_KEY, 'assignee-options', 'sistema'],
        queryFn: () => ticketsApi.assigneeOptions('sistema'),
        staleTime: 5 * 60_000,
      }),
    ),
  );
  const deliverableStatusMutation = mirrorStore(
    createMutation({
      mutationFn: (input: {
        projectId: number;
        deliverableId: number;
        status: ProjectDeliverableStatus;
      }) =>
        softwareProjectsApi.updateDeliverable(input.projectId, input.deliverableId, {
          status: input.status,
        }),
      onSuccess: (_data, variables) => {
        void queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY });
        notice.show(`Entrega marcada como ${projectDeliverableStatusLabel(variables.status)}.`);
      },
      onError: (err) => {
        notice.show(readError(err) ?? 'Não foi possível atualizar o status da entrega.', 'danger');
      },
    }),
  );
  const taskDueDateMutation = mirrorStore(
    createMutation({
      mutationFn: (input: { taskId: number; dueDate: string | null }) =>
        tasksApi.update(input.taskId, { dueDate: input.dueDate, dueTime: null }),
      onSuccess: (_data, variables) => {
        void queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY });
        void queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY });
        notice.show(
          variables.dueDate
            ? 'Prazo da tarefa atualizado.'
            : 'Prazo da tarefa removido.',
        );
      },
      onError: (err) => {
        notice.show(readError(err) ?? 'Não foi possível atualizar o prazo da tarefa.', 'danger');
      },
    }),
  );

  const update = (change: Partial<ProjectMapPrefs>) =>
    prefsStore.update((current) => ({ ...current, ...change }));

  async function copyShareLink(): Promise<void> {
    if (typeof window === 'undefined') return;
    const current = prefs.current;
    const url = buildProjectMapShareUrl(`${window.location.origin}${window.location.pathname}`, {
      mapMode: current.mapMode,
      statusFilter: current.statusFilter,
      groupBy: current.groupBy,
      projectIds: current.projectIds,
      personId: current.personId,
      from: current.from,
      to: current.to,
      search,
    });
    try {
      await navigator.clipboard.writeText(url);
      notice.show('Link do mapa copiado para compartilhar.');
    } catch {
      notice.show('Não foi possível copiar o link do mapa.', 'danger');
    }
  }

  return {
    data: {
      get view() {
        return prefs.current.view;
      },
      get mapMode() {
        return prefs.current.mapMode;
      },
      get statusFilter() {
        return prefs.current.statusFilter;
      },
      get groupBy() {
        return prefs.current.groupBy;
      },
      get search() {
        return search;
      },
      get entries() {
        return searchProjectMapEntries(map.current.data?.entries ?? [], search);
      },
      get period() {
        return { from: prefs.current.from, to: prefs.current.to };
      },
      get personId() {
        return prefs.current.personId;
      },
      get people() {
        return (people.current.data ?? []).map((person) => ({
          id: person.id,
          name: person.name,
          photo: person.avatarUrl ?? null,
        }));
      },
      get projects() {
        return (options.current.data?.items ?? []).map((project) => ({
          id: project.id,
          name: project.name,
        }));
      },
      get projectIds() {
        return prefs.current.projectIds;
      },
    },
    state: {
      get isLoading() {
        return map.current.isPending && prefs.current.view === 'map';
      },
      get isUpdatingStatus() {
        return deliverableStatusMutation.current.isPending;
      },
      get isUpdatingDeadline() {
        return taskDueDateMutation.current.isPending;
      },
      get error() {
        return map.current.error ? readError(map.current.error) : null;
      },
    },
    actions: {
      onSearchChange: (value) => {
        search = value;
      },
      onViewChange: (view) => update({ view }),
      onMapModeChange: (mapMode) => update({ mapMode }),
      onStatusFilterChange: (statusFilter) => update({ statusFilter }),
      onGroupByChange: (groupBy) => update({ groupBy }),
      onProjectsChange: (projectIds) => update({ projectIds }),
      onPeriodChange: (period) => update({ from: period.from, to: period.to }),
      onPersonChange: (personId) => update({ personId }),
      onCopyShareLink: () => {
        void copyShareLink();
      },
      onDeliverableStatusChange: (projectId, deliverableId, status) => {
        if (deliverableStatusMutation.current.isPending) return;
        deliverableStatusMutation.current.mutate({ projectId, deliverableId, status });
      },
      onTaskDueDateChange: (taskId, dueDate) => {
        if (taskDueDateMutation.current.isPending) return;
        taskDueDateMutation.current.mutate({ taskId, dueDate });
      },
    },
  };
}
