<!--
  @component
  A TELA DE TAREFAS — na TELA DE DADOS do grupo (`AzuosDataView`, skill `ui-standards`).

  - Cabeçalho: "Tarefas", com o ícone do menu e "Nova tarefa".
  - Cards principais: Em aberto, Atrasadas, Vencem na semana e Finalizadas.
  - Outros indicadores: Sem responsável, Com etapas pendentes e Com vínculos.
  - Barra: a busca avançada, o RESPONSÁVEL em destaque (o campo de pessoa, com a foto; fora do
    mapa, que tem o campo de pessoas dele) e o "Filtros" com a situação (as fixas e as próprias),
    a origem, de quem (da equipe ou minhas) e em uso ou arquivadas.
  - Os MODOS (Lista, Quadro, Calendário, Timeline e Mapa), logo acima do conteúdo. A Lista é o
    padrão de toda tela de dados: cards (padrão, paginados; o card inteiro abre a tarefa) ou a
    tabela (rola; a linha inteira abre a tarefa). Os outros modos entram no lugar da lista, com os
    mesmos recortes.

  Função pura de props: recebe o model da lista inteiro (`data`/`state`/`actions`) mais o que é
  da tela — `today`, `now`, `canCreate` e `onNew`/`onRefuse`.
-->
<script lang="ts" module>
  import {
    TASK_ORIGIN_LABELS,
    TASK_ORIGINS,
    TASK_STATUS_LABELS,
    TASK_STATUSES,
  } from '@template/shared/domain/task-flow.util';
  import { type TaskStage } from '@template/shared/schemas/task-stage.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type AzuosPersonPickerPerson } from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
  import { type TaskListModel } from '$lib/hooks/use-task-list/use-task-list.svelte';
  import { type TaskMapModel } from '$lib/hooks/use-task-map/use-task-map.svelte';

  export type AzuosTaskListViewProps = {
    data: TaskListModel['data'] & {
      today: string;
      now?: Date;
      map: TaskMapModel['data'];
      /** As situações próprias da área: as colunas do quadro e o filtro "Situação". */
      stages: TaskStage[];
      /** O começo do endereço da área (`/infra`, `/system`): para onde o mapa leva. */
      base?: string;
    };
    ui?: { canCreate?: boolean };
    state: TaskListModel['state'];
    actions: TaskListModel['actions'] & {
      onNew: () => void;
      onRefuse: (message: string) => void;
      map: TaskMapModel['actions'];
      /** "+ Nova situação" e o lápis da coluna própria: abrem o diálogo da situação. */
      onNewStage: () => void;
      onEditStage: (stage: TaskStage) => void;
    };
  };

  /** O que a tela diz de cada área: de onde as tarefas dela nascem. */
  const AREA_TEXT: Record<TaskListModel['data']['area'], { description: string; empty: string }> = {
    infra: {
      description: 'O trabalho da Infraestrutura: chamados, manutenções e o que for cadastrado à mão.',
      empty: 'Os chamados de Infraestrutura e as manutenções que vencem viram tarefa sozinhos. Para o resto, use "Nova tarefa".',
    },
    sistema: {
      description: 'O trabalho de Sistema: os chamados dos sistemas e o que for cadastrado à mão.',
      empty: 'Os chamados de Sistema viram tarefa sozinhos. Para o resto, use "Nova tarefa".',
    },
    manutencao: {
      description: 'O trabalho da Manutenção: os chamados e o que for cadastrado à mão.',
      empty: 'Os chamados da Manutenção viram tarefa sozinhos. Para o resto, use "Nova tarefa".',
    },
  };

  /** O responsável, à vista ao lado da busca: o campo de pessoa, com a foto. */
  export function taskOwnerField(value: string, people: AzuosPersonPickerPerson[]): FilterPanelField {
    return {
      key: 'ownerId',
      label: 'Responsável',
      control: 'person',
      ariaLabel: 'Responsável',
      allLabel: 'Todos os responsáveis',
      value,
      options: [],
      people,
    };
  }

  /**
   * O painel "Todos os filtros": a situação (as fixas e as próprias da área), a origem, de quem
   * (da equipe ou só as minhas) e em uso ou arquivadas — as duas escolhas de dois lados que antes
   * moravam na faixa de baixo da barra.
   */
  export function taskPanelFields(values: Record<string, string>, stages: TaskStage[]): FilterPanelField[] {
    const situations = [
      ...TASK_STATUSES.map((status) => ({ value: status, label: TASK_STATUS_LABELS[status] })),
      ...stages.map((stage) => ({ value: `stage:${stage.id}`, label: stage.label })),
    ];

    return [
      { key: 'status', label: 'Situação', control: 'select', ariaLabel: 'Situação', allLabel: 'Todas', value: values.status ?? '', options: situations },
      {
        key: 'origin',
        label: 'Origem',
        control: 'pills',
        ariaLabel: 'Origem',
        allLabel: 'Todas',
        value: values.origin ?? '',
        options: TASK_ORIGINS.map((origin) => ({ value: origin, label: TASK_ORIGIN_LABELS[origin] })),
      },
      {
        key: 'mine',
        label: 'De quem',
        control: 'pills',
        ariaLabel: 'Tarefas da equipe ou só as minhas',
        allLabel: 'Da equipe',
        value: values.mine ?? '',
        options: [{ value: 'mine', label: 'Minhas' }],
      },
      {
        key: 'archived',
        label: 'Mostrar',
        control: 'pills',
        ariaLabel: 'Em uso ou arquivadas',
        allLabel: 'Em uso',
        value: values.archived ?? '',
        options: [{ value: 'only', label: 'Arquivadas' }],
      },
    ];
  }
</script>

<script lang="ts">
  import AlarmClock from '@lucide/svelte/icons/alarm-clock';
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import Link from '@lucide/svelte/icons/link';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import ListTodo from '@lucide/svelte/icons/list-todo';
  import Plus from '@lucide/svelte/icons/plus';
  import UserX from '@lucide/svelte/icons/user-x';
  import { taskLinkKindsOf } from '@template/shared/domain/task-flow.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import type { AzuosViewMode } from '$lib/components/azuos-view-mode-toggle/azuos-view-mode-toggle.svelte';
  import TaskBoard from '$lib/components/azuos-task-board/azuos-task-board.svelte';
  import TaskCalendar from '$lib/components/azuos-task-calendar/azuos-task-calendar.svelte';
  import TaskCard from '$lib/components/azuos-task-card/azuos-task-card.svelte';
  import TaskMap from '$lib/components/azuos-task-map/azuos-task-map.svelte';
  import TaskTable from '$lib/components/azuos-task-table/azuos-task-table.svelte';
  import TaskTimeline from '$lib/components/azuos-task-timeline/azuos-task-timeline.svelte';
  import { useMediaQuery, XL_BREAKPOINT } from '$lib/hooks/use-media-query/use-media-query.svelte';
  import { useTableViewModel } from '$lib/hooks/use-table-view/use-table-view.svelte';
  import { type TaskView } from '$lib/hooks/use-task-list/use-task-list.svelte';

  let { data, ui, state: viewState, actions }: AzuosTaskListViewProps = $props();

  const tableView = useTableViewModel();
  const narrow = useMediaQuery(XL_BREAKPOINT);

  const view = $derived(data.listView);
  const isList = $derived(data.view === 'list');
  const currentViewMode = $derived(
    data.view === 'list'
      ? (tableView.forceCards || narrow.current ? 'cards' : 'table')
      : (data.view as AzuosViewMode),
  );

  function handleViewModeChange(mode: AzuosViewMode) {
    if (mode === 'table') {
      if (tableView.forceCards) tableView.actions.onToggle();
      actions.onViewChange('list');
    } else if (mode === 'cards') {
      if (!tableView.forceCards) tableView.actions.onToggle();
      actions.onViewChange('list');
    } else {
      actions.onViewChange(mode as TaskView);
    }
  }
  const cardActions = $derived({
    onOpen: actions.onOpen,
    onMove: actions.onMove,
    onRemove: actions.onAskRemove,
    onRestore: actions.onRestore,
    onSetDueDate: actions.onSetDueDate,
  });

  const summaryCards = $derived([
    { key: 'open', label: 'Em aberto', value: view.cardCounts.open ?? 0, icon: ClipboardList, tone: 'info' as const },
    { key: 'overdue', label: 'Atrasadas', value: view.cardCounts.overdue ?? 0, icon: AlarmClock, tone: 'danger' as const },
    { key: 'due-soon', label: 'Vencem na semana', value: view.cardCounts['due-soon'] ?? 0, icon: CalendarClock, tone: 'warning' as const },
    { key: 'done', label: 'Finalizadas', value: view.cardCounts.done ?? 0, icon: CircleCheck, tone: 'success' as const },
  ]);

  const indicators = $derived([
    { key: 'unowned', label: 'Sem responsável', count: view.indicatorCounts.unowned ?? 0, tone: 'warning' as const, icon: UserX },
    { key: 'pending-steps', label: 'Com etapas pendentes', count: view.indicatorCounts['pending-steps'] ?? 0, tone: 'brand' as const, icon: ListTodo },
    { key: 'linked', label: 'Com vínculos', count: view.indicatorCounts.linked ?? 0, tone: 'plum' as const, icon: Link },
  ]);
</script>

<DataView
  data={{
    title: 'Tarefas',
    description: AREA_TEXT[data.area].description,
    noun: ['tarefa', 'tarefas'],
    gender: 'feminine',
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Título, descrição, responsável ou etapa' },
    /* O mapa tem o campo de pessoas dele: o responsável à vista sai de lá. */
    featured: data.view === 'map' ? undefined : taskOwnerField(view.featuredValue, data.people),
    panelFields: taskPanelFields(view.panelValues, data.stages),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: { title: 'Nenhuma tarefa ainda', description: AREA_TEXT[data.area].empty },
  }}
  ui={{
    icon: ListChecks,
    emptyIcon: ListChecks,
    viewToggle: {
      data: {
        modes: ['table', 'cards', 'board', 'calendar', 'timeline', 'map'],
        value: currentViewMode,
      },
      actions: {
        onChange: handleViewModeChange,
      },
    },
  }}
  state={{
    /* O quadro, o calendário, a timeline e o mapa se desenham mesmo vazios: o calendário sem
       tarefa ainda navega pelos meses. Os estados de lista valem só na lista. */
    isLoading: viewState.isLoading && isList,
    isRefetching: viewState.isRefetching,
    error: viewState.error,
    isEmpty: viewState.isEmpty && isList,
    isFilteredOut: viewState.isFilteredOut && isList,
    hasFilter: viewState.hasFilter,
    isBoard: !isList,
  }}
  {actions}
>
  {#snippet headerActions()}
    {#if ui?.canCreate !== false}
      <ActionButton data={{ label: 'Nova tarefa' }} ui={{ variant: 'primary', icon: Plus }} actions={{ onClick: actions.onNew }} />
    {/if}
  {/snippet}

  {#snippet emptyAction()}
    {#if ui?.canCreate !== false}
      <ActionButton data={{ label: 'Nova tarefa' }} ui={{ icon: Plus }} actions={{ onClick: actions.onNew }} />
    {/if}
  {/snippet}

  {#snippet notice()}
    {#if viewState.actionError}
      <ErrorState data={{ message: viewState.actionError }} ui={{ variant: 'inline' }} />
    {/if}
    {#if viewState.isTruncated}
      <p class="text-muted-foreground text-xs" role="status">
        Mostrando {data.tasks.length} de {data.total}. A busca e os filtros também procuram no servidor: use-os para ver
        o resto.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleTasks as task (task.id)}
      <TaskCard data={{ task, now: data.now }} actions={cardActions} />
    {/each}
  {/snippet}

  {#snippet table()}
    <div data-slot="task-table">
      <TaskTable data={{ tasks: data.visibleTasks, now: data.now }} actions={cardActions} />
    </div>
  {/snippet}

  {#snippet board()}
    {#if data.view === 'board'}
      <TaskBoard
        data={{ tasks: data.tasks, stages: data.stages, now: data.now }}
        ui={{ canManageStages: ui?.canCreate !== false }}
        state={{ isMoving: viewState.isMutating }}
        actions={{
          onOpen: actions.onOpen,
          onMove: actions.onMove,
          onStage: actions.onStage,
          onSetDueDate: actions.onSetDueDate,
          onRefuse: actions.onRefuse,
          onNewStage: actions.onNewStage,
          onEditStage: actions.onEditStage,
        }}
      />
    {:else if data.view === 'calendar'}
      <TaskCalendar
        data={{ tasks: data.tasks, month: data.month, now: data.now }}
        actions={{ onOpen: actions.onOpen, onRangeChange: actions.onRangeChange }}
      />
    {:else if data.view === 'map'}
      <TaskMap
        data={{
          tasks: data.tasks,
          people: data.people,
          peopleIds: data.map.peopleIds,
          positions: data.map.positions,
          now: data.now,
          base: data.base,
          kinds: taskLinkKindsOf(data.area),
        }}
        state={{ isLoading: viewState.isLoading }}
        actions={actions.map}
      />
    {:else}
      <TaskTimeline
        data={{ tasks: data.tasks, window: data.window, zoom: data.zoom, today: data.today, now: data.now }}
        state={{ isLoading: viewState.isLoading }}
        actions={{
          onShift: actions.onShiftWindow,
          onToday: actions.onWindowToday,
          onZoom: actions.onZoom,
          onOpen: actions.onOpen,
        }}
      />
    {/if}
  {/snippet}
</DataView>
