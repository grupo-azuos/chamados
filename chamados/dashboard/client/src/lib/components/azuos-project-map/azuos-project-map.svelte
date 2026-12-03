<!--
  @component
  O MAPA DOS PROJETOS — visão rápida e visual de tudo que está em andamento e dos prazos em todos
  os sistemas, em cinco formatos complementares:

  - **Timeline Fluxo**: colunas cronológicas reais (sem colunas vazias) × raias recolhíveis no
    canvas interativo, com caminho crítico, zoom, minimapa e painel lateral de detalhes.
  - **Árvore Progressiva**: raiz → projetos expansíveis sob demanda → itens.
  - **Constelação**: hub central com projetos distribuídos nos 4 quadrantes e vínculos cruzados.
  - **Roadmap Gantt**: linha do tempo horizontal por semanas com barras de duração e linha Hoje.
  - **Clusters**: cartões por projeto (ou por faixa de prazo) com prévia enxuta e expansão em tela
    cheia.

  Inclui filtros de busca, responsável, situação rápida, projetos, período e tipos, além do botão
  "Copiar link" que gera um endereço pronto com o recorte atual para compartilhar com o gestor.

  - `data`: `entries`, `search`, `projects`, `projectIds`, `period`, `personId`, `people`,
    `mapMode`, `statusFilter`, `groupBy`.
  - `ui`: `isCentral` (mapa de um sistema na Central, sem seletor de projetos nem links internos).
  - `state`: `isLoading`, `isUpdatingStatus`, `error`, `canEdit`.
  - `actions`: `onSearchChange`, `onProjectsChange`, `onPeriodChange`, `onPersonChange`,
    `onMapModeChange`, `onStatusFilterChange`, `onGroupByChange`, `onCopyShareLink`,
    `onAddDeliverable`, `onEditDeliverable`, `onDeliverableStatusChange`.
-->
<script lang="ts" module>
  import { type ProjectDeliverableStatus } from '@template/shared/domain/software-project.util';
  import {
    type ProjectMapDeliverable,
    type ProjectMapEntry,
  } from '@template/shared/schemas/project-map.schema';

  import { type AzuosDateRange } from '$lib/components/azuos-date-range-field/azuos-date-range-field.svelte';
  import { type AzuosPersonPickerPerson } from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
  import {
    type ProjectMapGroupBy,
    type ProjectMapMode,
    type ProjectMapStatusFilter,
  } from '$lib/utils/project-map.util';

  export type AzuosProjectMapProps = {
    data: {
      entries: ProjectMapEntry[];
      search?: string;
      projects: { id: number; name: string }[];
      /** Os sistemas escolhidos; vazio é todos. */
      projectIds: string[];
      period: AzuosDateRange;
      /** A pessoa do filtro; vazio é todo mundo. */
      personId: string;
      people: AzuosPersonPickerPerson[];
      mapMode: ProjectMapMode;
      statusFilter: ProjectMapStatusFilter;
      groupBy: ProjectMapGroupBy;
    };
    /**
     * `isCentral`: o mapa de UM sistema na Central, para quem pede chamado — sem o "Projetos", e o
     * chamado e a tarefa não levam ao painel (que é do time); o GitHub continua abrindo.
     */
    ui?: { isCentral?: boolean };
    state?: {
      isLoading?: boolean;
      isUpdatingStatus?: boolean;
      isUpdatingDeadline?: boolean;
      error?: string | null;
      canEdit?: boolean;
    };
    actions: {
      onSearchChange?: (search: string) => void;
      onProjectsChange: (projectIds: string[]) => void;
      onPeriodChange: (period: AzuosDateRange) => void;
      onPersonChange: (personId: string) => void;
      onMapModeChange: (mode: ProjectMapMode) => void;
      onStatusFilterChange: (status: ProjectMapStatusFilter) => void;
      onGroupByChange: (groupBy: ProjectMapGroupBy) => void;
      onCopyShareLink?: () => void;
      onAddDeliverable?: (projectId: number, projectName: string) => void;
      onEditDeliverable?: (projectId: number, deliverable: ProjectMapDeliverable) => void;
      onDeliverableStatusChange?: (
        projectId: number,
        deliverableId: number,
        status: ProjectDeliverableStatus,
      ) => void;
      onTaskDueDateChange?: (taskId: number, dueDate: string | null) => void;
    };
  };
</script>

<script lang="ts">
  import AlertOctagon from '@lucide/svelte/icons/alert-octagon';
  import AlertTriangle from '@lucide/svelte/icons/alert-triangle';
  import CheckCircle2 from '@lucide/svelte/icons/check-circle-2';
  import Clock from '@lucide/svelte/icons/clock';
  import Flame from '@lucide/svelte/icons/flame';
  import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
  import Link2 from '@lucide/svelte/icons/link-2';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import Network from '@lucide/svelte/icons/network';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';

  import ActionButton, {
    actionButton,
  } from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import CollapsibleFilters from '$lib/components/azuos-collapsible-filters/azuos-collapsible-filters.svelte';
  import DateRangeField from '$lib/components/azuos-date-range-field/azuos-date-range-field.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import ExpandableScreen from '$lib/components/azuos-expandable-screen/azuos-expandable-screen.svelte';
  import FilterField from '$lib/components/azuos-filter-field/azuos-filter-field.svelte';
  import IndicatorChips, {
    type AzuosIndicatorChip,
  } from '$lib/components/azuos-indicator-chips/azuos-indicator-chips.svelte';
  import InputGroup from '$lib/components/azuos-input-group/azuos-input-group.svelte';
  import LoadingState from '$lib/components/azuos-loading-state/azuos-loading-state.svelte';
  import MultiSelectField from '$lib/components/azuos-multi-select-field/azuos-multi-select-field.svelte';
  import PersonPickerField from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
  import {
    Popover,
    PopoverContent,
    PopoverTrigger,
  } from '$lib/components/azuos-popover/azuos-popover';
  import SegmentedControl from '$lib/components/azuos-segmented-control/azuos-segmented-control.svelte';
  import { cn } from '$lib/utils/cn';
  import {
    buildProjectMapView,
    PROJECT_MAP_GROUP_OPTIONS,
    PROJECT_MAP_KIND_TOGGLES,
    PROJECT_MAP_KINDS,
    PROJECT_MAP_MODE_OPTIONS,
    type ProjectMapKind,
  } from '$lib/utils/project-map.util';
  import MapClusters from './azuos-project-map-clusters.svelte';
  import FlowCanvas from './azuos-project-map-flow-canvas.svelte';
  import MapGantt from './azuos-project-map-gantt.svelte';

  let { data, ui, state: mapState, actions }: AzuosProjectMapProps = $props();

  /* Estados puramente visuais desta tela: tipos visíveis, só urgentes, tela cheia e foco 100%. */
  let kinds = $state<ProjectMapKind[]>([...PROJECT_MAP_KINDS]);
  let urgentOnly = $state(false);
  let isExpanded = $state(false);
  let isFullCanvas = $state(false);

  function toggleFullscreen(expanded: boolean) {
    if (!expanded) {
      isExpanded = true;
      isFullCanvas = false;
      return;
    }
    isFullCanvas = !isFullCanvas;
  }

  function closeExpanded() {
    isExpanded = false;
    isFullCanvas = false;
  }

  const view = $derived(
    buildProjectMapView(data.entries, {
      kinds,
      status: data.statusFilter,
      urgentOnly,
      isCentral: ui?.isCentral,
    }),
  );

  const projectOptions = $derived(
    data.projects.map((project) => ({ value: String(project.id), label: project.name })),
  );

  const KIND_OPTIONS = PROJECT_MAP_KIND_TOGGLES.map((item) => ({
    value: item.kind,
    label: item.label,
  }));

  const statusIndicatorChips = $derived<AzuosIndicatorChip[]>([
    { key: 'active', label: 'Ativos', count: view.summary.active, tone: 'blue', icon: Clock },
    {
      key: 'review',
      label: 'Revisão',
      count: view.summary.review,
      tone: 'yellow',
      icon: GitPullRequest,
    },
    {
      key: 'blocked',
      label: 'Bloqueados',
      count: view.summary.blocked,
      tone: 'red',
      icon: AlertOctagon,
    },
    { key: 'overdue', label: 'Atrasados', count: view.summary.overdue, tone: 'red', icon: Flame },
    {
      key: 'done',
      label: 'Concluídos',
      count: view.summary.done,
      tone: 'green',
      icon: CheckCircle2,
    },
  ]);

  const selectedStatusKeys = $derived(data.statusFilter === 'all' ? [] : [data.statusFilter]);

  function toggleStatusChip(key: string) {
    const next = key as ProjectMapStatusFilter;
    actions.onStatusFilterChange(data.statusFilter === next ? 'all' : next);
  }

  function clearPanel() {
    actions.onProjectsChange([]);
    actions.onPeriodChange({ from: null, to: null });
    kinds = [...PROJECT_MAP_KINDS];
  }

  function clearAll() {
    actions.onSearchChange?.('');
    actions.onPersonChange('');
    actions.onStatusFilterChange('all');
    urgentOnly = false;
    clearPanel();
  }
</script>

{#snippet toolbar(expanded: boolean)}
  {@const panelCount =
    Number(data.projectIds.length > 0) +
    Number(Boolean(data.period.from || data.period.to)) +
    Number(kinds.length !== PROJECT_MAP_KINDS.length)}
  {@const hasAnyFilter =
    panelCount > 0 ||
    Boolean(data.personId || data.search?.trim()) ||
    data.statusFilter !== 'all' ||
    urgentOnly}

  <div class="flex flex-col gap-3">
    <!-- Linha 1: 5 formatos do mapa + resumo vivo + ações rápidas para o gestor -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="max-w-full overflow-x-auto">
        <SegmentedControl
          data={{ value: data.mapMode, options: PROJECT_MAP_MODE_OPTIONS }}
          ui={{ ariaLabel: 'Formato do mapa dos projetos' }}
          actions={{ onChange: (value) => actions.onMapModeChange(value as ProjectMapMode) }}
        />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <span class="text-muted-foreground text-xs font-medium tabular-nums">
          {view.summary.visible}/{view.summary.total} visíveis · {view.summary.done} concluídos
          {#if view.summary.overdue > 0}
            · <span class="text-destructive font-semibold">{view.summary.overdue} atrasado{view.summary.overdue > 1 ? 's' : ''}</span>
          {/if}
        </span>

        {#if actions.onCopyShareLink && !ui?.isCentral}
          <ActionButton
            data={{ label: 'Copiar link' }}
            ui={{ variant: 'secondary', size: 'sm', icon: Link2 }}
            actions={{ onClick: actions.onCopyShareLink }}
          />
        {/if}

        {#if data.mapMode === 'clusters'}
          <ActionButton
            data={{ label: expanded && isFullCanvas ? 'Sair da tela cheia' : 'Tela cheia' }}
            ui={{
              variant: 'ghost',
              size: 'sm',
              icon: expanded && isFullCanvas ? Minimize2 : Maximize2,
            }}
            actions={{ onClick: () => toggleFullscreen(expanded) }}
          />
        {/if}
      </div>
    </div>

    <!-- Linha 2: Busca, Responsável e painel de filtros adicionais -->
    <CollapsibleFilters
      data={{ label: 'Filtros do mapa', activeCount: panelCount }}
      state={{ hasFilter: hasAnyFilter }}
      actions={{ onClear: clearAll }}
    >
      {#snippet primary()}
        {#if actions.onSearchChange}
          <InputGroup
            data={{
              label: 'Buscar',
              name: 'mapSearch',
              value: data.search ?? '',
              placeholder: 'Projeto, entrega, tarefa, chamado ou pessoa',
            }}
            actions={{ onChange: (value) => actions.onSearchChange?.(value) }}
          />
        {/if}
        <FilterField data={{ label: 'Responsável' }}>
          <PersonPickerField
            data={{
              value: data.personId,
              people: data.people,
              leading: [{ value: '', label: 'Todos os responsáveis' }],
            }}
            ui={{
              ariaLabel: 'Responsável',
              placeholder: 'Todos os responsáveis',
              className: 'w-full',
            }}
            actions={{ onChange: actions.onPersonChange }}
          />
        </FilterField>
      {/snippet}

      {#snippet panel()}
        <Popover>
          <PopoverTrigger class={actionButton({ variant: 'secondary', size: 'lg' })}>
            <SlidersHorizontal class="size-4" aria-hidden="true" />
            {panelCount ? `Filtros · ${panelCount}` : 'Filtros'}
          </PopoverTrigger>
          <PopoverContent align="end" class="w-96 max-w-full">
            <div class="mb-4 flex items-center justify-between gap-3">
              <h3 class="text-sm font-semibold">Todos os filtros</h3>
              <ActionButton
                data={{ label: 'Limpar tudo' }}
                ui={{ variant: 'ghost', size: 'sm' }}
                actions={{ onClick: clearPanel }}
              />
            </div>
            <div class="grid min-w-0 gap-4">
              {#if !ui?.isCentral}
                <FilterField data={{ label: 'Projetos' }}>
                  <MultiSelectField
                    data={{
                      values: data.projectIds,
                      options: projectOptions,
                      placeholder: 'Todos os projetos',
                      noun: 'projetos',
                    }}
                    ui={{ ariaLabel: 'Projetos no mapa', className: 'w-full' }}
                    actions={{ onChange: actions.onProjectsChange }}
                  />
                </FilterField>
              {/if}
              <DateRangeField
                data={{ label: 'Período', name: 'mapPeriod', value: data.period }}
                ui={{ placeholder: 'Todo o período', className: 'w-full' }}
                actions={{ onChange: actions.onPeriodChange }}
              />
              <FilterField data={{ label: 'Mostrar' }}>
                <MultiSelectField
                  data={{
                    values: kinds,
                    options: KIND_OPTIONS,
                    placeholder: 'Nada no mapa',
                    noun: 'tipos',
                  }}
                  ui={{ ariaLabel: 'Mostrar no mapa', className: 'w-full' }}
                  actions={{ onChange: (values) => (kinds = values as ProjectMapKind[]) }}
                />
              </FilterField>
            </div>
          </PopoverContent>
        </Popover>
      {/snippet}
    </CollapsibleFilters>

    <!-- Linha 3: Indicadores clicáveis (padrão do sistema) + controles do formato escolhido -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <IndicatorChips
        data={{
          label: 'Indicadores',
          items: statusIndicatorChips,
          selectedKeys: selectedStatusKeys,
        }}
        state={{ isLoading: mapState?.isLoading }}
        actions={{ onToggle: toggleStatusChip }}
      />

      <div class="flex flex-wrap items-center gap-2">
        {#if data.mapMode === 'clusters'}
          <SegmentedControl
            data={{ value: data.groupBy, options: PROJECT_MAP_GROUP_OPTIONS }}
            ui={{ ariaLabel: 'Agrupar clusters' }}
            actions={{ onChange: (value) => actions.onGroupByChange(value as ProjectMapGroupBy) }}
          />
        {:else}
          <ActionButton
            data={{ label: urgentOnly ? 'Mostrando urgentes' : 'Só urgentes' }}
            ui={{ variant: urgentOnly ? 'secondary' : 'ghost', size: 'sm', icon: AlertTriangle }}
            actions={{ onClick: () => (urgentOnly = !urgentOnly) }}
          />
        {/if}
      </div>
    </div>
  </div>
{/snippet}

{#snippet body(expanded: boolean)}
  {#if mapState?.error}
    <ErrorState data={{ message: mapState.error }} ui={{ variant: 'inline' }} />
  {:else if mapState?.isLoading}
    <LoadingState data={{ label: 'Carregando o mapa dos projetos…' }} />
  {:else if data.entries.length === 0}
    <EmptyState
      data={{
        title: 'Nenhum projeto no mapa',
        description: 'Escolha outros projetos ou limpe os filtros para ver o andamento.',
      }}
      ui={{ icon: Network }}
    />
  {:else if data.mapMode === 'clusters'}
    <MapClusters
      data={{
        groupBy: data.groupBy,
        clusters: view.clusters,
        deadlineGroups: view.deadlineGroups,
      }}
      ui={{ isCentral: ui?.isCentral }}
      state={{
        canEdit: mapState?.canEdit,
        isUpdatingDeadline: mapState?.isUpdatingDeadline,
      }}
      actions={{
        onAddDeliverable: actions.onAddDeliverable,
        onEditDeliverable: actions.onEditDeliverable,
        onTaskDueDateChange: actions.onTaskDueDateChange,
      }}
    />
  {:else if data.mapMode === 'gantt'}
    <MapGantt
      data={{ view }}
      ui={{ isCentral: ui?.isCentral }}
      state={{
        canEdit: mapState?.canEdit,
        isExpanded: expanded,
        isFullCanvas: expanded && isFullCanvas,
        isUpdatingStatus: mapState?.isUpdatingStatus,
        isUpdatingDeadline: mapState?.isUpdatingDeadline,
      }}
      actions={{
        onToggleFullscreen: () => toggleFullscreen(expanded),
        onAddDeliverable: actions.onAddDeliverable,
        onEditDeliverable: actions.onEditDeliverable,
        onDeliverableStatusChange: actions.onDeliverableStatusChange,
        onTaskDueDateChange: actions.onTaskDueDateChange,
      }}
    />
  {:else}
    <FlowCanvas
      data={{ mode: data.mapMode, view, statusFilter: data.statusFilter }}
      ui={{ isCentral: ui?.isCentral }}
      state={{
        canEdit: mapState?.canEdit,
        isExpanded: expanded,
        isFullCanvas: expanded && isFullCanvas,
        isUpdatingStatus: mapState?.isUpdatingStatus,
        isUpdatingDeadline: mapState?.isUpdatingDeadline,
      }}
      actions={{
        onToggleFullscreen: () => toggleFullscreen(expanded),
        onAddDeliverable: actions.onAddDeliverable,
        onEditDeliverable: actions.onEditDeliverable,
        onDeliverableStatusChange: actions.onDeliverableStatusChange,
        onTaskDueDateChange: actions.onTaskDueDateChange,
      }}
    />
  {/if}
{/snippet}

<section aria-label="Mapa dos projetos" class="flex flex-col gap-4">
  {@render toolbar(false)}
  {@render body(false)}
  <ExpandableScreen
    data={{
      title: 'Mapa dos projetos',
      description: 'Entregas, tarefas, chamados e prazos em todos os projetos. Esc fecha.',
    }}
    state={{ isOpen: isExpanded }}
    actions={{ onClose: closeExpanded }}
  >
    <div class="flex h-full flex-col gap-4 overflow-hidden p-6">
      {#if !isFullCanvas}
        {@render toolbar(true)}
      {:else if data.mapMode === 'clusters'}
        <div class="flex justify-end">
          <ActionButton
            data={{ label: 'Sair da tela cheia' }}
            ui={{ variant: 'secondary', size: 'sm', icon: Minimize2 }}
            actions={{ onClick: () => (isFullCanvas = false) }}
          />
        </div>
      {/if}
      <div
        class={cn(
          'min-h-0 flex-1',
          data.mapMode === 'clusters' && 'overflow-y-auto pb-6',
        )}
      >
        {@render body(true)}
      </div>
    </div>
  </ExpandableScreen>
</section>
