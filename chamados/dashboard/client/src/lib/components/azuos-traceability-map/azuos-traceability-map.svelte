<!--
  @component
  O MAPA DE RASTREABILIDADE da Infraestrutura — usuário, computador e departamento, e tudo o que
  está vinculado a eles (máquinas, chamados, estoque, patrimônio, descartes e tarefas), no formato
  das ilhas do paralegal.

  "Ver por" escolhe o tipo do ponto de partida (computador, departamento ou pessoa) e o botão ao
  lado abre a busca para escolher qual. Chips de categoria permitem filtrar os tipos visíveis no
  mapa (com as contagens de cada tipo). O que está em aberto tem a linha tracejada e animada; o
  responsável de antes fica apagado, com a linha pontilhada. Cada caixa leva de volta a esta tela:
  a pessoa e o departamento viram o novo ponto de partida; o resto abre num diálogo sobre o mapa.
  "Expandir" põe o mapa na tela inteira.

  - `data`: `focus`, `id`, `choiceLabel` (o nome do escolhido), o `graph` que veio da API (nulo
    antes da escolha) e `params` (o endereço de agora, para os links das caixas).
  - `state`: `isLoading`, `error`.
  - `actions`: `onFocusChange`, `onOpenPicker`.
-->
<script lang="ts" module>
  import LifeBuoy from '@lucide/svelte/icons/life-buoy';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Package from '@lucide/svelte/icons/package';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import type { LucideIcon } from '@lucide/svelte';
  import type { Snippet } from 'svelte';
  import {
    type TraceabilityFocus,
    type TraceabilityGraph,
  } from '@template/shared/schemas/traceability.schema';

  import { type AzuosCardTone } from '$lib/utils/card-tone.util';
  import {
    type TraceabilityFilterKey,
    type TraceabilityListItem,
    type TraceabilityTreeRow,
    type TraceabilityViewMode,
  } from '$lib/utils/traceability-map.util';

  export type TraceabilityClusterViewRenderProps = {
    rows: TraceabilityTreeRow[];
    totalCount: number;
    summaryText: string;
    resetKey: string;
    onOpen: (item: TraceabilityListItem) => void;
  };

  export type TraceabilityTableViewRenderProps = TraceabilityClusterViewRenderProps & {
    isAutoExpanded: boolean;
  };

  export type AzuosTraceabilityMapProps = {
    data: {
      focus: TraceabilityFocus;
      /** O ponto de partida escolhido; vazio antes da escolha. */
      id: string;
      /** Modo de visualização ativo (`table` Lista, `cards` Clusters ou `map` Mapa). */
      viewMode?: TraceabilityViewMode;
      /** O nome do ponto de partida escolhido; nulo antes da escolha. */
      choiceLabel?: string | null;
      graph: TraceabilityGraph | null;
      /** O endereço de agora, sem o "?". */
      params?: string;
    };
    state?: { isLoading?: boolean; error?: string | null };
    actions: {
      onFocusChange: (focus: TraceabilityFocus) => void;
      /** Abre a busca do ponto de partida. */
      onOpenPicker: () => void;
      /** Alterna entre Lista (`table`), Clusters (`cards`) e Mapa (`map`). */
      onViewModeChange?: (mode: TraceabilityViewMode) => void;
      /** Abre o destino de um item da lista/clusters (diálogo de detalhe ou troca de foco). */
      onNavigate?: (href: string) => void;
    };
    /** Conteúdo do modo Lista (tabela colapsável), composto pela rota da feature. */
    tableView?: Snippet<[TraceabilityTableViewRenderProps]>;
    /** Conteúdo do modo Clusters (um cluster por linkagem), composto pela rota da feature. */
    clustersView?: Snippet<[TraceabilityClusterViewRenderProps]>;
  };

  export const TRACEABILITY_FOCUS_OPTIONS: { value: TraceabilityFocus; label: string }[] = [
    { value: 'computer', label: 'Computador' },
    { value: 'department', label: 'Departamento' },
    { value: 'person', label: 'Pessoa' },
  ];

  const CHOOSE_LABELS: Record<TraceabilityFocus, string> = {
    computer: 'Escolher o computador',
    department: 'Escolher o departamento',
    person: 'Escolher a pessoa',
  };

  const PICK_HINTS: Record<TraceabilityFocus, string> = {
    computer:
      'Escolha um computador para ver quem usa, os chamados, o estoque, os descartes e as tarefas dele.',
    department:
      'Escolha um departamento para ver máquinas, responsáveis, chamados, estoque, descartes e tarefas.',
    person:
      'Escolha uma pessoa para ver máquinas, chamados, itens de estoque, descartes e tarefas no nome dela.',
  };

  const FILTER_SPECS: readonly {
    key: TraceabilityFilterKey;
    label: string;
    tone: AzuosCardTone;
    icon: LucideIcon;
  }[] = [
    { key: 'computer', label: 'Máquinas', tone: 'blue', icon: Monitor },
    { key: 'ticket', label: 'Chamados', tone: 'red', icon: LifeBuoy },
    { key: 'stock', label: 'Estoque', tone: 'copper', icon: Package },
    { key: 'disposal', label: 'Descarte', tone: 'slate', icon: Trash2 },
    { key: 'task', label: 'Tarefas', tone: 'yellow', icon: ListChecks },
  ];
</script>

<script lang="ts">
  import Network from '@lucide/svelte/icons/network';
  import Search from '@lucide/svelte/icons/search';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import ExpandableScreen from '$lib/components/azuos-expandable-screen/azuos-expandable-screen.svelte';
  import IndicatorChips from '$lib/components/azuos-indicator-chips/azuos-indicator-chips.svelte';
  import LoadingState from '$lib/components/azuos-loading-state/azuos-loading-state.svelte';
  import SegmentedControl from '$lib/components/azuos-segmented-control/azuos-segmented-control.svelte';
  import ViewModeToggle, {
    type AzuosViewMode,
    type AzuosViewModeItem,
  } from '$lib/components/azuos-view-mode-toggle/azuos-view-mode-toggle.svelte';
  import { useMediaQuery, XL_BREAKPOINT } from '$lib/hooks/use-media-query/use-media-query.svelte';
  import {
    buildTraceabilityItems,
    buildTraceabilityMap,
    buildTraceabilityTree,
    filterTraceabilityGraph,
    traceabilityCategoryCounts,
    traceabilityItemsSummaryText,
    traceabilitySummaryText,
  } from '$lib/utils/traceability-map.util';
  import MapCanvas from './azuos-traceability-map-canvas.svelte';

  let { data, state: mapState, actions, tableView, clustersView }: AzuosTraceabilityMapProps = $props();

  const viewModeItems = $derived<AzuosViewModeItem[]>([
    ...(tableView ? [{ mode: 'table', label: 'Ver em lista' }] : []),
    ...(clustersView ? [{ mode: 'cards', label: 'Ver em clusters' }] : []),
    { mode: 'map', label: 'Ver em mapa' },
  ]);

  const narrow = useMediaQuery(XL_BREAKPOINT);
  let isFullscreen = $state(false);
  let selectedFilters = $state<TraceabilityFilterKey[]>([]);
  let localViewMode = $state<TraceabilityViewMode>('map');

  const viewMode = $derived<TraceabilityViewMode>(data.viewMode ?? localViewMode);
  /* Abaixo de xl a tabela vira clusters automaticamente, igual às demais telas do sistema. */
  const effectiveViewMode = $derived.by<TraceabilityViewMode>(() => {
    if (viewMode === 'table' && narrow.current && clustersView) return 'cards';
    if (viewMode === 'table' && !tableView) return 'map';
    if (viewMode === 'cards' && !clustersView) return 'map';

    return viewMode;
  });

  function handleViewModeChange(mode: AzuosViewMode) {
    const next = mode as TraceabilityViewMode;
    localViewMode = next;
    if (next !== 'map') isFullscreen = false;
    actions.onViewModeChange?.(next);
  }

  function handleOpenItem(item: TraceabilityListItem) {
    if (!item.href) return;
    actions.onNavigate?.(item.href);
  }

  function toggleFullscreen() {
    isFullscreen = !isFullscreen;
  }

  function closeFullscreen() {
    isFullscreen = false;
  }

  const choiceKey = $derived(`${data.focus}:${data.id}`);
  $effect(() => {
    void choiceKey;
    selectedFilters = [];
  });

  const filterChips = $derived.by(() => {
    if (!data.graph || data.graph.nodes.length === 0) return [];
    const counts = traceabilityCategoryCounts(data.graph);

    return FILTER_SPECS.map((spec) => ({ ...spec, count: counts[spec.key] }));
  });

  const filteredGraph = $derived(
    data.graph ? filterTraceabilityGraph(data.graph, selectedFilters) : null,
  );

  const searchParams = $derived(new URLSearchParams(data.params ?? ''));

  const summaryText = $derived(filteredGraph ? traceabilitySummaryText(filteredGraph) : '');

  const map = $derived(
    filteredGraph ? buildTraceabilityMap(filteredGraph, searchParams) : null,
  );

  const listItems = $derived(
    data.graph ? buildTraceabilityItems(data.graph, searchParams, selectedFilters) : [],
  );

  const treeRows = $derived(
    data.graph ? buildTraceabilityTree(data.graph, searchParams, selectedFilters) : [],
  );

  const listSummaryText = $derived(traceabilityItemsSummaryText(listItems));

  const tableResetKey = $derived(`${choiceKey}:${selectedFilters.join(',')}`);

  const isViewEmpty = $derived(
    effectiveViewMode === 'map'
      ? !map || map.nodes.length === 0
      : treeRows.length === 0,
  );

  function toggleFilter(key: string) {
    const filterKey = key as TraceabilityFilterKey;
    selectedFilters = selectedFilters.includes(filterKey)
      ? selectedFilters.filter((item) => item !== filterKey)
      : [...selectedFilters, filterKey];
  }
</script>

{#snippet toolbar()}
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-3">
      <SegmentedControl
        data={{ value: data.focus, options: TRACEABILITY_FOCUS_OPTIONS }}
        ui={{ ariaLabel: 'Ver por' }}
        actions={{ onChange: (value) => actions.onFocusChange(value as TraceabilityFocus) }}
      />
      <ActionButton
        data={{ label: data.choiceLabel ?? CHOOSE_LABELS[data.focus] }}
        ui={{ variant: 'secondary', icon: Search }}
        actions={{ onClick: actions.onOpenPicker }}
      />
      {#if effectiveViewMode === 'map'}
        <ul aria-label="Legenda" class="text-muted-foreground flex flex-wrap items-center gap-4 text-xs">
          <li class="flex items-center gap-1.5">
            <svg aria-hidden="true" width="24" height="4"><line x1="0" y1="2" x2="24" y2="2" stroke="var(--primary)" stroke-width="2" stroke-dasharray="6 4" /></svg>Em aberto
          </li>
          <li class="flex items-center gap-1.5">
            <svg aria-hidden="true" width="24" height="4" class="opacity-60"><line x1="0" y1="2" x2="24" y2="2" stroke="var(--muted-foreground)" stroke-width="2" stroke-dasharray="2 4" /></svg>De antes
          </li>
        </ul>
      {/if}
      {#if viewModeItems.length > 1}
        <ViewModeToggle
          data={{ modes: viewModeItems, value: viewMode }}
          ui={{ ariaLabel: 'Modo de visualização da rastreabilidade', className: 'ml-auto' }}
          actions={{ onChange: handleViewModeChange }}
        />
      {/if}
    </div>
    {#if filterChips.length > 0 && !mapState?.isLoading && !mapState?.error}
      <IndicatorChips
        data={{ label: 'Vinculados', items: filterChips, selectedKeys: selectedFilters }}
        actions={{ onToggle: toggleFilter }}
      />
    {/if}
    {#if data.graph?.hasMoreTickets && !mapState?.isLoading && !mapState?.error}
      <p role="status" class="text-muted-foreground text-xs">
        Mostrando os chamados mais recentes (abertos primeiro). Há outros chamados antigos fora desta visão.
      </p>
    {/if}
  </div>
{/snippet}

{#snippet body(fullscreen: boolean)}
  {#if mapState?.error}
    <ErrorState data={{ message: mapState.error }} ui={{ variant: 'inline' }} />
  {:else if !data.id}
    <EmptyState data={{ title: 'Escolha o ponto de partida', description: PICK_HINTS[data.focus] }} ui={{ icon: Network }} />
  {:else if mapState?.isLoading}
    <LoadingState data={{ label: 'Carregando a rastreabilidade…' }} />
  {:else if isViewEmpty && selectedFilters.length > 0}
    <EmptyState
      data={{ title: 'Nenhum item deste tipo', description: 'Limpe os filtros acima para ver todos os itens vinculados.' }}
      ui={{ icon: Network }}
    />
  {:else if isViewEmpty}
    <EmptyState
      data={{ title: 'Nada ligado a esta escolha', description: 'Nenhuma máquina, chamado, item de estoque, descarte ou tarefa vinculado ainda.' }}
      ui={{ icon: Network }}
    />
  {:else if effectiveViewMode === 'table' && tableView}
    {@render tableView({
      rows: treeRows,
      totalCount: listItems.length,
      summaryText: listSummaryText,
      resetKey: tableResetKey,
      isAutoExpanded: selectedFilters.length > 0,
      onOpen: handleOpenItem,
    })}
  {:else if effectiveViewMode === 'cards' && clustersView}
    {@render clustersView({
      rows: treeRows,
      totalCount: listItems.length,
      summaryText: listSummaryText,
      resetKey: tableResetKey,
      onOpen: handleOpenItem,
    })}
  {:else if map}
    <MapCanvas
      data={{ map, summaryText }}
      state={{ isFullscreen: fullscreen }}
      actions={{ onToggleFullscreen: toggleFullscreen }}
    />
  {/if}
{/snippet}

<section aria-label="Rastreabilidade" class="flex flex-col gap-3">
  {@render toolbar()}
  {@render body(false)}
  <ExpandableScreen
    data={{ title: 'Rastreabilidade', description: 'Cada caixa leva ao que ela é. Esc fecha.' }}
    state={{ isOpen: isFullscreen }}
    actions={{ onClose: closeFullscreen }}
  >
    <div class="flex h-full flex-col gap-3 p-6">
      {@render toolbar()}
      <div class="min-h-0 flex-1">{@render body(true)}</div>
    </div>
  </ExpandableScreen>
</section>
