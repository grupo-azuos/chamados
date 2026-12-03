import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import { type Task } from '@template/shared/schemas/task.schema';
import { writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { tasksApi } from '$lib/api/tasks.api';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { SOFTWARE_PROJECTS_QUERY_KEY } from '$lib/hooks/use-software-project-list/use-software-project-list.svelte';
import { TASKS_QUERY_KEY } from '$lib/hooks/use-task-list/use-task-list.svelte';

/**
 * TAREFAS DE SISTEMA VINCULADAS A UM ITEM DO CRONOGRAMA — permite consultar, vincular e
 * desvincular tarefas direto no modal de compromisso ou registro de `/system/schedule`.
 *
 * Em edição (`eventId !== null`), as mudanças gravam na hora via `tasksApi.addLinks` /
 * `tasksApi.removeLink`. Em criação (`eventId === null`), ficam numa lista pendente e são
 * vinculadas logo após o item do cronograma ser criado (`onFlushPending`).
 */
export type ScheduleEventTaskSummary = {
  id: number;
  title: string;
  status: Task['status'];
  linkId: number | null;
};

export type ScheduleEventTasksModel = {
  data: {
    linked: ScheduleEventTaskSummary[];
    term: string;
    results: ScheduleEventTaskSummary[];
  };
  state: {
    isLoading: boolean;
    isSearching: boolean;
    isMutating: boolean;
    error: string | null;
  };
  actions: {
    onTermChange: (term: string) => void;
    onSearch: () => void;
    onLink: (task: ScheduleEventTaskSummary) => void;
    onUnlink: (task: ScheduleEventTaskSummary) => void;
    onFlushPending: (createdEventId: number) => Promise<void>;
  };
};

const LINKED_PAGE_SIZE = 50;
const SEARCH_PAGE_SIZE = 15;

/** Projeta uma tarefa da API no resumo exibido no modal do cronograma. */
export function toScheduleEventTaskSummary(
  task: Pick<Task, 'id' | 'title' | 'status' | 'links'>,
  eventId: number | null,
): ScheduleEventTaskSummary {
  const link =
    eventId === null
      ? null
      : (task.links.find(
          (item) => item.kind === 'schedule_event' && item.targetId === eventId,
        ) ?? null);

  return {
    id: task.id,
    title: task.title,
    status: task.status,
    linkId: link?.id ?? null,
  };
}

/** Exclui dos resultados da busca as tarefas que já estão vinculadas ao item. */
export function filterAvailableScheduleTasks(
  candidates: readonly ScheduleEventTaskSummary[],
  linked: readonly ScheduleEventTaskSummary[],
): ScheduleEventTaskSummary[] {
  return candidates.filter((item) => !linked.some((linkedItem) => linkedItem.id === item.id));
}

export function useScheduleEventTasksModel(eventId: number | null): ScheduleEventTasksModel {
  const queryClient = useQueryClient();

  let term = $state('');
  let searchResults = $state<ScheduleEventTaskSummary[]>([]);
  let isSearching = $state(false);
  let pending = $state<ScheduleEventTaskSummary[]>([]);
  let error = $state<string | null>(null);
  let searchVersion = 0;

  const linkedQuery = mirrorStore(
    createQuery(
      writable({
        queryKey: [...TASKS_QUERY_KEY, 'schedule-event', eventId],
        queryFn: () =>
          tasksApi.list({
            area: 'sistema',
            linkKind: 'schedule_event',
            linkId: eventId ?? undefined,
            archived: 'hide',
            page: 1,
            pageSize: LINKED_PAGE_SIZE,
          }),
        enabled: eventId !== null,
      }),
    ),
  );

  const linked = $derived<ScheduleEventTaskSummary[]>(
    eventId === null
      ? pending
      : (linkedQuery.current.data?.items ?? []).map((task) =>
          toScheduleEventTaskSummary(task, eventId),
        ),
  );

  const visibleResults = $derived(filterAvailableScheduleTasks(searchResults, linked));

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY }),
    ]);

  const linkMutation = mirrorStore(
    createMutation({
      mutationFn: async (task: ScheduleEventTaskSummary) => {
        if (eventId === null) return;
        await tasksApi.addLinks(task.id, {
          links: [{ kind: 'schedule_event', targetId: eventId }],
        });
      },
      onSuccess: () => {
        error = null;
        void invalidate();
      },
      onError: (failure: unknown) => {
        error = readError(failure);
      },
    }),
  );

  const unlinkMutation = mirrorStore(
    createMutation({
      mutationFn: async (task: ScheduleEventTaskSummary) => {
        if (task.linkId === null) return;
        await tasksApi.removeLink(task.id, task.linkId);
      },
      onSuccess: () => {
        error = null;
        void invalidate();
      },
      onError: (failure: unknown) => {
        error = readError(failure);
      },
    }),
  );

  async function runSearch(): Promise<void> {
    const version = ++searchVersion;
    isSearching = true;
    error = null;
    try {
      const page = await tasksApi.list({
        area: 'sistema',
        search: term.trim() || undefined,
        archived: 'hide',
        page: 1,
        pageSize: SEARCH_PAGE_SIZE,
      });
      if (version !== searchVersion) return;
      searchResults = page.items.map((task) => toScheduleEventTaskSummary(task, eventId));
    } catch (failure) {
      if (version !== searchVersion) return;
      searchResults = [];
      error = readError(failure);
    } finally {
      if (version === searchVersion) isSearching = false;
    }
  }

  function handleLink(task: ScheduleEventTaskSummary): void {
    error = null;
    if (eventId === null) {
      if (!pending.some((item) => item.id === task.id)) {
        pending = [...pending, { ...task, linkId: null }];
      }
      return;
    }
    linkMutation.current.mutate(task);
  }

  function handleUnlink(task: ScheduleEventTaskSummary): void {
    error = null;
    if (eventId === null) {
      pending = pending.filter((item) => item.id !== task.id);
      return;
    }
    unlinkMutation.current.mutate(task);
  }

  async function flushPending(createdEventId: number): Promise<void> {
    if (eventId !== null || pending.length === 0) return;
    const toLink = [...pending];
    await Promise.all(
      toLink.map((task) =>
        tasksApi.addLinks(task.id, {
          links: [{ kind: 'schedule_event', targetId: createdEventId }],
        }),
      ),
    );
    pending = [];
    await invalidate();
  }

  return {
    data: {
      get linked() {
        return linked;
      },
      get term() {
        return term;
      },
      get results() {
        return visibleResults;
      },
    },
    state: {
      get isLoading() {
        return eventId !== null && linkedQuery.current.isPending;
      },
      get isSearching() {
        return isSearching;
      },
      get isMutating() {
        return linkMutation.current.isPending || unlinkMutation.current.isPending;
      },
      get error() {
        return error ?? (linkedQuery.current.error ? readError(linkedQuery.current.error) : null);
      },
    },
    actions: {
      onTermChange: (value) => {
        term = value;
      },
      onSearch: () => {
        void runSearch();
      },
      onLink: handleLink,
      onUnlink: handleUnlink,
      onFlushPending: flushPending,
    },
  };
}
