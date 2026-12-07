import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { type Task } from '@template/shared/schemas/task.schema';
import { writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { tasksApi } from '$lib/api/tasks.api';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { SOFTWARE_PROJECTS_QUERY_KEY } from '$lib/hooks/use-software-project-list/use-software-project-list.svelte';
import { TASKS_QUERY_KEY } from '$lib/hooks/use-task-list/use-task-list.svelte';

/**
 * TAREFAS DE SISTEMA VINCULADAS A UM ITEM DO CRONOGRAMA — permite consultar, marcar e desmarcar
 * tarefas no diálogo de busca (`AzuosScheduleTasksSearchField`) direto no modal de compromisso ou
 * registro de `/system/schedule`.
 *
 * Em edição (`eventId !== null`), marcar ou desmarcar grava na hora via `tasksApi.addLinks` /
 * `tasksApi.removeLink`. Em criação (`eventId === null`), guarda em rascunho e vincula logo após
 * o item do cronograma ser criado (`onFlushPending`).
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
    available: ScheduleEventTaskSummary[];
    selectedIds: string[];
    hasMoreAvailable: boolean;
    hasMoreLinked: boolean;
  };
  state: {
    isLoading: boolean;
    isMutating: boolean;
    error: string | null;
  };
  actions: {
    onSelectionChange: (ids: string[]) => void;
    onUnlink: (task: ScheduleEventTaskSummary) => void;
    onFlushPending: (createdEventId: number) => Promise<void>;
  };
};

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

/** Junta tarefas vinculadas com o catálogo carregado, sem duplicar IDs. */
export function mergeScheduleTaskOptions(
  available: readonly ScheduleEventTaskSummary[],
  linked: readonly ScheduleEventTaskSummary[],
): ScheduleEventTaskSummary[] {
  const merged = [...available];
  for (const item of linked) {
    if (!merged.some((existing) => existing.id === item.id)) {
      merged.unshift(item);
    }
  }

  return merged;
}

/** Calcula quais IDs entraram e quais saíram quando a seleção múltipla muda. */
export function diffSelectedTaskIds(
  current: readonly ScheduleEventTaskSummary[],
  nextIds: readonly string[],
): { toLink: number[]; toUnlink: ScheduleEventTaskSummary[] } {
  const nextNumeric = nextIds.map(Number).filter((id) => Number.isInteger(id) && id > 0);
  const currentIds = current.map((task) => task.id);

  return {
    toLink: nextNumeric.filter((id) => !currentIds.includes(id)),
    toUnlink: current.filter((task) => !nextNumeric.includes(task.id)),
  };
}

function mapTaskPage(
  page: { items: readonly Task[] } | undefined,
  eventId: number | null,
): ScheduleEventTaskSummary[] {
  return (page?.items ?? []).map((task) => toScheduleEventTaskSummary(task, eventId));
}

function isPageTruncated(page: { total: number; items: readonly unknown[] } | undefined): boolean {
  if (!page) return false;

  return page.total > page.items.length;
}

function firstErrorOf(first: unknown, second: unknown): string | null {
  if (first) return readError(first);
  if (second) return readError(second);

  return null;
}

async function syncScheduleEventTaskLinks(
  eventId: number,
  input: { toLink: number[]; toUnlink: ScheduleEventTaskSummary[] },
): Promise<void> {
  const linkCalls = input.toLink.map((taskId) =>
    tasksApi.addLinks(taskId, {
      links: [{ kind: 'schedule_event', targetId: eventId }],
    }),
  );
  const unlinkCalls = input.toUnlink
    .filter((task): task is ScheduleEventTaskSummary & { linkId: number } => task.linkId !== null)
    .map((task) => tasksApi.removeLink(task.id, task.linkId));

  await Promise.all([...linkCalls, ...unlinkCalls]);
}

export function useScheduleEventTasksModel(eventId: number | null): ScheduleEventTasksModel {
  const queryClient = useQueryClient();

  let pending = $state<ScheduleEventTaskSummary[]>([]);
  let error = $state<string | null>(null);

  const availableQuery = mirrorStore(
    createQuery(
      writable({
        queryKey: [...TASKS_QUERY_KEY, 'schedule-event-options'],
        queryFn: () =>
          tasksApi.list({
            area: 'sistema',
            archived: 'hide',
            page: 1,
            pageSize: MAX_PAGE_SIZE,
          }),
      }),
    ),
  );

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
            pageSize: MAX_PAGE_SIZE,
          }),
        enabled: eventId !== null,
      }),
    ),
  );

  const available = $derived<ScheduleEventTaskSummary[]>(
    mapTaskPage(availableQuery.current.data, eventId),
  );
  const linked = $derived<ScheduleEventTaskSummary[]>(
    eventId === null ? pending : mapTaskPage(linkedQuery.current.data, eventId),
  );
  const options = $derived(mergeScheduleTaskOptions(available, linked));
  const selectedIds = $derived(linked.map((task) => String(task.id)));
  const hasMoreAvailable = $derived(isPageTruncated(availableQuery.current.data));
  const hasMoreLinked = $derived(eventId !== null && isPageTruncated(linkedQuery.current.data));

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY }),
    ]);

  const syncMutation = mirrorStore(
    createMutation({
      mutationFn: async (input: { toLink: number[]; toUnlink: ScheduleEventTaskSummary[] }) => {
        if (eventId === null) return;
        await syncScheduleEventTaskLinks(eventId, input);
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

  function handleSelectionChange(nextIds: string[]): void {
    error = null;
    if (eventId === null) {
      pending = nextIds
        .map((value) => options.find((item) => String(item.id) === value))
        .filter((item): item is ScheduleEventTaskSummary => item !== undefined)
        .map((item) => ({ ...item, linkId: null }));
      return;
    }

    const diff = diffSelectedTaskIds(linked, nextIds);
    if (diff.toLink.length === 0 && diff.toUnlink.length === 0) return;
    syncMutation.current.mutate(diff);
  }

  function handleUnlink(task: ScheduleEventTaskSummary): void {
    error = null;
    if (eventId === null) {
      pending = pending.filter((item) => item.id !== task.id);
      return;
    }
    if (task.linkId === null) return;
    syncMutation.current.mutate({ toLink: [], toUnlink: [task] });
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

  const queryError = $derived(
    firstErrorOf(availableQuery.current.error, linkedQuery.current.error),
  );

  return {
    data: {
      get linked() {
        return linked;
      },
      get available() {
        return options;
      },
      get selectedIds() {
        return selectedIds;
      },
      get hasMoreAvailable() {
        return hasMoreAvailable;
      },
      get hasMoreLinked() {
        return hasMoreLinked;
      },
    },
    state: {
      get isLoading() {
        return availableQuery.current.isPending || (eventId !== null && linkedQuery.current.isPending);
      },
      get isMutating() {
        return syncMutation.current.isPending;
      },
      get error() {
        return error ?? queryError;
      },
    },
    actions: {
      onSelectionChange: handleSelectionChange,
      onUnlink: handleUnlink,
      onFlushPending: flushPending,
    },
  };
}
