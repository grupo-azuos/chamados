import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import { type RoleContext } from '@template/shared/domain/role-context.util';
import { addDays, brasiliaClock } from '@template/shared/domain/task-flow.util';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { type Task, type TaskListQuery, type TaskPage } from '@template/shared/schemas/task.schema';
import { derived, get, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { tasksApi } from '$lib/api/tasks.api';
import { ticketsApi } from '$lib/api/tickets.api';
import { type AzuosPersonPickerPerson } from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  serverSearchOf,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { SOFTWARE_PROJECTS_QUERY_KEY } from '$lib/hooks/use-software-project-list/use-software-project-list.svelte';
import {
  type GanttWindow,
  ganttWindowOf,
  shiftGanttWindow,
  type TimelineZoom,
} from '$lib/utils/task-gantt.util';

import { taskDataViewConfig, taskServerScopeOf, type TaskServerScope } from './task-data-view.util';

/**
 * O MODEL DA TELA DE TAREFAS: os modos de ver, os filtros, a página, o mês do calendário e as
 * ações que não precisam de formulário (finalizar, reabrir, marcar etapa, apagar).
 *
 * TELA DE DADOS (skill `ui-standards`): todos os modos trazem o que cabe no recorte (até
 * `MAX_PAGE_SIZE`; o calendário e a timeline, do período à vista), e a busca avançada, o
 * responsável, os filtros do painel, os cards e os indicadores valem aqui (`useDataView`,
 * `task-data-view.util.ts`) — sobre a lista e sobre o quadro, o calendário, a timeline e o mapa.
 * O responsável, a situação, a origem, "Minhas" e "Arquivadas" vão também ao servidor, como já
 * iam; com a lista cortada, o termo mais longo da busca também.
 *
 * "Cards" não é um modo daqui: a lista é a tabela OU a grade de cards (cards por padrão, paginados;
 * a tabela rola), e quem escolhe entre as duas é a troca do sistema inteiro (`AzuosTableViewToggle`).
 */
export const TASK_VIEWS = ['list', 'board', 'calendar', 'timeline', 'map'] as const;
export type TaskView = (typeof TASK_VIEWS)[number];

export const TASK_VIEW_LABELS: Record<TaskView, string> = {
  list: 'Lista',
  board: 'Quadro',
  calendar: 'Calendário',
  timeline: 'Timeline',
  map: 'Mapa',
};

export const TASKS_QUERY_KEY = ['tasks'] as const;

/** A equipe de um módulo (o "Responsável" das tarefas), por área. */
export const TEAM_OPTIONS_QUERY_KEY = ['tickets', 'team-options'] as const;

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type TaskListView = Omit<DataViewData<Task>, 'rows' | 'visibleRows'>;

export type TaskListModel = {
  data: {
    area: RoleContext;
    view: TaskView;
    /** As tarefas que passaram nos recortes — o quadro, o calendário, a timeline e o mapa. */
    tasks: Task[];
    /** O pedaço da lista: a página dos cards, ou o que a tabela já rolou. */
    visibleTasks: Task[];
    /** Quantas existem no servidor — pode ser mais do que as que vieram. */
    total: number;
    alerts: TaskPage['alerts'];
    /** O estado da tela de dados: busca, filtros, card, selos, modo e página. */
    listView: TaskListView;
    /** O mês em que o calendário abre: `aaaa-mm`. */
    month: string;
    /** Os dias à vista na timeline e o zoom dela. */
    window: GanttWindow;
    zoom: TimelineZoom;
    people: AzuosPersonPickerPerson[];
    selected: Task | null;
    removing: Task | null;
  };
  state: {
    isLoading: boolean;
    isRefetching: boolean;
    isEmpty: boolean;
    isFilteredOut: boolean;
    hasFilter: boolean;
    isTruncated: boolean;
    isMutating: boolean;
    error: string | null;
    actionError: string | null;
  };
  actions: DataViewActions & {
    onViewChange: (view: TaskView) => void;
    onMonthChange: (month: string) => void;
    /** O calendário mudou o período à mostra (mês, semana, dia, lista ou ano): busca esse período. */
    onRangeChange: (range: TaskRange) => void;
    onShiftWindow: (weeks: number) => void;
    onWindowToday: () => void;
    onZoom: (zoom: TimelineZoom) => void;
    onOpen: (task: Task) => void;
    onClose: () => void;
    onMove: (task: Task, status: 'done' | 'reopened') => void;
    /** Põe a tarefa numa situação própria, ou (`null`) a devolve à coluna fixa. */
    onStage: (task: Task, stageId: number | null) => void;
    /** Define ou limpa o prazo (só data) direto da lista, card ou quadro. */
    onSetDueDate?: (task: Task, dueDate: string | null) => void;
    onToggleStep: (task: Task, stepId: number, done: boolean) => void;
    onRemoveLink: (task: Task, linkId: number) => void;
    onAskRemove: (task: Task) => void;
    onCancelRemove: () => void;
    onConfirmRemove: () => void;
    /** Devolve a tarefa arquivada a "Em uso". */
    onRestore: (task: Task) => void;
    onRetry: () => void;
  };
};

/** O período à mostra no calendário: `from` e `to` em `aaaa-mm-dd`, e o dia de referência. */
export type TaskRange = { from: string; to: string; anchor: string };

const VIEW_STORAGE_KEY = 'azuos:tasks:view';

function storedView(area: RoleContext): TaskView {
  try {
    const value = localStorage.getItem(`${VIEW_STORAGE_KEY}:${area}`);
    /* Quem tinha guardado o antigo modo "cards" volta para a lista: os cards são a lista. */
    return TASK_VIEWS.includes(value as TaskView) ? (value as TaskView) : 'list';
  } catch {
    return 'list';
  }
}

function storeView(area: RoleContext, view: TaskView): void {
  try {
    localStorage.setItem(`${VIEW_STORAGE_KEY}:${area}`, view);
  } catch {
    /* Sem armazenamento (aba anônima): o modo vale só enquanto a aba está aberta. */
  }
}

/** O primeiro e o último dia do mês `aaaa-mm`. */
export function monthRange(month: string): { from: string; to: string } {
  const from = `${month}-01`;
  const next = addDays(`${month}-28`, 4).slice(0, 7);

  return { from, to: addDays(`${next}-01`, -1) };
}

export function shiftMonth(month: string, delta: number): string {
  const [year, value] = month.split('-').map(Number) as [number, number];
  const index = year * 12 + (value - 1) + delta;

  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

function queryOf(
  area: RoleContext,
  view: TaskView,
  scope: TaskServerScope,
  month: string,
  range: TaskRange | null = null,
  window: GanttWindow | null = null,
): Partial<TaskListQuery> & Pick<TaskListQuery, 'area'> {
  const ranged = view === 'calendar' || view === 'timeline';

  return {
    area,
    ...scope,
    page: 1,
    pageSize: MAX_PAGE_SIZE,
    ...(ranged ? rangeOf(view, month, range, window) : {}),
  };
}

/** O calendário busca o período que mostra (a semana, o ano); a timeline, o mês. */
function rangeOf(
  view: TaskView,
  month: string,
  range: TaskRange | null,
  window: GanttWindow | null,
): { from: string; to: string } {
  if (view === 'calendar' && range) return { from: range.from, to: range.to };
  if (view === 'timeline' && window) return window;

  return monthRange(month);
}

export function useTaskListModel(area: RoleContext): TaskListModel {
  const queryClient = useQueryClient();

  const viewStore = writable<TaskView>(storedView(area));
  const view = mirrorStore(viewStore);
  /* O recorte que vai ao servidor. Uma STORE: esta versão do @tanstack/svelte-query recebe as
     opções como store. Nasce "em uso", como a tela sempre abriu. */
  const serverScope = writable<TaskServerScope>({ archived: 'hide' });
  const monthStore = writable<string>(brasiliaClock().day.slice(0, 7));
  const month = mirrorStore(monthStore);
  const rangeStore = writable<TaskRange | null>(null);
  const zoomStore = writable<TimelineZoom>('month');
  const zoom = mirrorStore(zoomStore);
  const windowStore = writable<GanttWindow>(ganttWindowOf(brasiliaClock().day, 'month'));
  const window = mirrorStore(windowStore);

  let selectedId = $state<number | null>(null);
  let removing = $state<Task | null>(null);
  let actionError = $state<string | null>(null);

  const list = mirrorStore(
    createQuery(
      derived(
        [viewStore, serverScope, monthStore, rangeStore, windowStore],
        ([v, scope, m, r, w]) => {
          const query = queryOf(area, v, scope, m, r, w);
          return {
            queryKey: [...TASKS_QUERY_KEY, 'list', query],
            queryFn: () => tasksApi.list(query),
            placeholderData: (previous: TaskPage | undefined) => previous,
          };
        },
      ),
    ),
  );

  /* O "Responsável", os "Participantes" e o filtro de responsável: quem tem acesso ao módulo
     destas tarefas — não o diretório inteiro do admin-console. */
  const people = mirrorStore(
    createQuery(
      writable({
        queryKey: [...TEAM_OPTIONS_QUERY_KEY, area],
        queryFn: () => ticketsApi.teamOptions(area),
        staleTime: 5 * 60_000,
      }),
    ),
  );

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY }),
    ]);
  const onDone = {
    onSuccess: () => {
      actionError = null;
      void refresh();
    },
    onError: (error: unknown) => {
      actionError = readError(error);
    },
  };

  const move = mirrorStore(
    createMutation({
      mutationFn: (input: { id: number; status: 'done' | 'reopened' }) =>
        tasksApi.setStatus(input.id, { status: input.status }),
      ...onDone,
    }),
  );
  const stage = mirrorStore(
    createMutation({
      mutationFn: (input: { id: number; stageId: number | null }) =>
        tasksApi.setStage(input.id, input.stageId),
      ...onDone,
    }),
  );
  const setDueDate = mirrorStore(
    createMutation({
      mutationFn: (input: { id: number; dueDate: string | null }) =>
        tasksApi.update(input.id, { dueDate: input.dueDate, dueTime: null }),
      ...onDone,
    }),
  );
  const toggleStep = mirrorStore(
    createMutation({
      mutationFn: (input: { id: number; stepId: number; done: boolean }) =>
        tasksApi.setStepDone(input.id, input.stepId, input.done),
      ...onDone,
    }),
  );
  const unlink = mirrorStore(
    createMutation({
      mutationFn: (input: { id: number; linkId: number }) =>
        tasksApi.removeLink(input.id, input.linkId),
      ...onDone,
    }),
  );
  const restore = mirrorStore(
    createMutation({ mutationFn: (id: number) => tasksApi.restore(id), ...onDone }),
  );
  const remove = mirrorStore(
    createMutation({
      mutationFn: (id: number) => tasksApi.remove(id),
      onSuccess: () => {
        actionError = null;
        removing = null;
        selectedId = null;
        void refresh();
      },
      onError: (error: unknown) => {
        actionError = readError(error);
      },
    }),
  );

  /* "Agora" fica parado enquanto a tela está aberta: a tarefa não muda de card no meio da leitura. */
  const now = Date.now();
  const items = (): Task[] => list.current.data?.items ?? [];
  const dataView = useDataView(items, taskDataViewConfig(now), {
    onChange: (next) =>
      serverScope.set(
        taskServerScopeOf(
          next,
          serverSearchOf({
            search: next.search,
            isTruncated: (list.current.data?.total ?? 0) > items().length,
            current: get(serverScope).search ?? '',
          }),
        ),
      ),
  });
  const tasks = $derived(dataView.data.rows);

  const listState = () =>
    dataViewListStateOf({
      query: list.current,
      filteredCount: tasks.length,
      hasFilter: dataView.state.hasFilter,
    });

  return {
    data: {
      area,
      get view() {
        return view.current;
      },
      get tasks() {
        return tasks;
      },
      get visibleTasks() {
        return dataView.data.visibleRows;
      },
      get total() {
        return list.current.data?.total ?? 0;
      },
      get alerts() {
        return list.current.data?.alerts ?? { overdue: 0, dueSoon: 0 };
      },
      get listView() {
        const { rows: _rows, visibleRows: _visibleRows, ...listView } = dataView.data;

        return listView;
      },
      get month() {
        return month.current;
      },
      get window() {
        return window.current;
      },
      get zoom() {
        return zoom.current;
      },
      get people() {
        return (people.current.data ?? []).map((person) => ({
          id: person.id,
          name: person.name,
          photo: person.avatarUrl ?? null,
        }));
      },
      get selected() {
        return items().find((task) => task.id === selectedId) ?? null;
      },
      get removing() {
        return removing;
      },
    },
    state: {
      get isLoading() {
        return list.current.isPending;
      },
      get isRefetching() {
        return list.current.isRefetching;
      },
      get isEmpty() {
        return listState().isEmpty;
      },
      get isFilteredOut() {
        return listState().isFilteredOut;
      },
      get hasFilter() {
        return dataView.state.hasFilter;
      },
      get isTruncated() {
        return listState().isTruncated;
      },
      get isMutating() {
        return (
          move.current.isPending ||
          stage.current.isPending ||
          setDueDate.current.isPending ||
          toggleStep.current.isPending ||
          remove.current.isPending ||
          unlink.current.isPending
        );
      },
      get error() {
        return list.current.error ? readError(list.current.error) : null;
      },
      get actionError() {
        return actionError;
      },
    },
    actions: {
      ...dataView.actions,
      onViewChange: (next) => {
        viewStore.set(next);
        storeView(area, next);
      },
      onMonthChange: (next) => monthStore.set(next),
      onShiftWindow: (weeks) => windowStore.set(shiftGanttWindow(window.current, weeks)),
      onWindowToday: () => windowStore.set(ganttWindowOf(brasiliaClock().day, zoom.current)),
      onZoom: (next) => {
        zoomStore.set(next);
        windowStore.set(ganttWindowOf(brasiliaClock().day, next));
      },
      onRangeChange: (next) => {
        rangeStore.set(next);
        /* O mês acompanha o calendário: trocar para a timeline continua no mesmo mês. */
        monthStore.set(next.anchor.slice(0, 7));
      },
      onOpen: (task) => {
        selectedId = task.id;
      },
      onClose: () => {
        selectedId = null;
      },
      onMove: (task, status) => move.current.mutate({ id: task.id, status }),
      onStage: (task, stageId) => stage.current.mutate({ id: task.id, stageId }),
      onSetDueDate: (task, dueDate) => setDueDate.current.mutate({ id: task.id, dueDate }),
      onToggleStep: (task, stepId, done) =>
        toggleStep.current.mutate({ id: task.id, stepId, done }),
      onRemoveLink: (task, linkId) => unlink.current.mutate({ id: task.id, linkId }),
      onAskRemove: (task) => {
        removing = task;
      },
      onCancelRemove: () => {
        removing = null;
      },
      onConfirmRemove: () => {
        if (removing) remove.current.mutate(removing.id);
      },
      onRestore: (task) => restore.current.mutate(task.id),
      onRetry: () => void list.current.refetch(),
    },
  };
}
