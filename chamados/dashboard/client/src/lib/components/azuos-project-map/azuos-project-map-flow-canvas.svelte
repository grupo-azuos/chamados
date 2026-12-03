<!--
  @component
  CANVAS INTERATIVO DO MAPA DE PROJETOS — renderiza as visões Timeline Fluxo, Árvore Progressiva
  e Constelação sobre `@xyflow/svelte` com zoom, pan, minimapa, foco de cadeia e painel lateral de
  detalhes ao clicar em qualquer nó.
-->
<script lang="ts" module>
  import { type ProjectDeliverableStatus } from '@template/shared/domain/software-project.util';
  import { type ProjectMapDeliverable } from '@template/shared/schemas/project-map.schema';

  import {
    type ProjectMapStatusFilter,
    type ProjectMapView,
  } from '$lib/utils/project-map.util';
  import { type ProjectMapCanvasMode } from '$lib/utils/project-map-layouts.util';

  export type AzuosProjectMapFlowCanvasProps = {
    data: {
      mode: ProjectMapCanvasMode;
      view: ProjectMapView;
      statusFilter: ProjectMapStatusFilter;
    };
    ui?: {
      isCentral?: boolean;
    };
    state?: {
      canEdit?: boolean;
      isExpanded?: boolean;
      isFullCanvas?: boolean;
      isUpdatingStatus?: boolean;
      isUpdatingDeadline?: boolean;
    };
    actions?: {
      onToggleFullscreen?: () => void;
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
  import '@xyflow/svelte/dist/style.css';

  import Network from '@lucide/svelte/icons/network';
  import {
    Background,
    type Edge,
    MiniMap,
    type Node,
    SvelteFlow,
    SvelteFlowProvider,
  } from '@xyflow/svelte';

  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import {
    buildConstellationGraph,
    buildProgressiveTreeGraph,
    buildTimelineFlowGraph,
    type ProjectMapFlowLaneNodeData,
    type ProjectMapFlowWorkNodeData,
  } from '$lib/utils/project-map-layouts.util';
  import { setProjectMapFlowContext } from './azuos-project-map-flow.context';
  import FlowControls from './azuos-project-map-flow-controls.svelte';
  import Inspector from './azuos-project-map-inspector.svelte';
  import CollapsedNode from './azuos-project-map-node-collapsed.svelte';
  import ColumnNode from './azuos-project-map-node-column.svelte';
  import HubNode from './azuos-project-map-node-hub.svelte';
  import LaneNode from './azuos-project-map-node-lane.svelte';
  import WorkNode from './azuos-project-map-node-work.svelte';

  let { data, ui, state: canvasState, actions }: AzuosProjectMapFlowCanvasProps = $props();

  const nodeTypes = {
    workItem: WorkNode,
    lane: LaneNode,
    hub: HubNode,
    column: ColumnNode,
    collapsedPill: CollapsedNode,
  };

  let collapsedProjectIds = $state<number[]>([]);
  let expandedTreeProjectIds = $state<number[] | null>(null);
  let criticalOnly = $state(false);
  let showCrossLinks = $state(true);
  let selectedKey = $state<string | null>(null);
  let isolatedKey = $state<string | null>(null);

  const activeProjectIds = $derived(
    data.view.clusters
      .filter((cluster) => cluster.items.length > 0)
      .map((cluster) => cluster.project.id),
  );

  const resolvedExpandedTreeIds = $derived(
    expandedTreeProjectIds ?? activeProjectIds.slice(0, 2),
  );

  const allLanesCollapsed = $derived(
    activeProjectIds.length > 0 && collapsedProjectIds.length >= activeProjectIds.length,
  );
  const allTreeExpanded = $derived(
    activeProjectIds.length > 0 && resolvedExpandedTreeIds.length >= activeProjectIds.length,
  );

  const graph = $derived.by(() => {
    if (data.mode === 'timeline') {
      return buildTimelineFlowGraph(data.view, {
        statusFilter: data.statusFilter,
        collapsedProjectIds,
        selectedKey,
        isolatedKey,
        criticalOnly,
      });
    }
    if (data.mode === 'tree') {
      return buildProgressiveTreeGraph(data.view, {
        statusFilter: data.statusFilter,
        expandedProjectIds: resolvedExpandedTreeIds,
        selectedKey,
        isolatedKey,
      });
    }

    return buildConstellationGraph(data.view, {
      statusFilter: data.statusFilter,
      showCrossLinks,
      selectedKey,
      isolatedKey,
    });
  });

  const allItems = $derived(data.view.clusters.flatMap((cluster) => cluster.items));
  const selectedItem = $derived(
    selectedKey ? (allItems.find((item) => item.key === selectedKey) ?? null) : null,
  );

  let nodes = $state.raw<Node[]>([]);
  let edges = $state.raw<Edge[]>([]);

  $effect(() => {
    nodes = graph.nodes;
    edges = graph.edges;
  });

  /* Só re-enquadra ao trocar de formato (Timeline / Árvore / Constelação). Expandir ou recolher
     projetos e clicar em itens preserva integralmente o zoom e a posição atuais do usuário. */
  const fitKey = $derived(data.mode);

  function toggleLaneOrTree(projectId: number) {
    if (data.mode === 'tree') {
      const current = resolvedExpandedTreeIds;
      expandedTreeProjectIds = current.includes(projectId)
        ? current.filter((id) => id !== projectId)
        : [...current, projectId];
      return;
    }
    collapsedProjectIds = collapsedProjectIds.includes(projectId)
      ? collapsedProjectIds.filter((id) => id !== projectId)
      : [...collapsedProjectIds, projectId];
  }

  function toggleAllLanes() {
    collapsedProjectIds = allLanesCollapsed ? [] : [...activeProjectIds];
  }

  function toggleAllTree() {
    expandedTreeProjectIds = allTreeExpanded ? [] : [...activeProjectIds];
  }

  function handleSelectItem(key: string) {
    selectedKey = selectedKey === key ? null : key;
    if (selectedKey === null) isolatedKey = null;
  }

  function handleCloseInspector() {
    selectedKey = null;
    isolatedKey = null;
  }

  function handleToggleIsolate() {
    if (!selectedItem) return;
    isolatedKey = isolatedKey === selectedItem.key ? null : selectedItem.key;
  }

  function miniMapNodeColor(node: Node): string {
    if (node.type === 'column') return 'transparent';
    if (node.type === 'hub') return 'var(--foreground)';
    if (node.type === 'lane') {
      const laneData = node.data as ProjectMapFlowLaneNodeData;

      return cardToneClasses(laneData.cluster.tone).color;
    }
    if (node.type === 'workItem') {
      const workData = node.data as ProjectMapFlowWorkNodeData;

      return workData.accentColor;
    }

    return 'var(--muted-foreground)';
  }

  setProjectMapFlowContext({
    onSelectItem: handleSelectItem,
    onToggleLane: toggleLaneOrTree,
    onAddDeliverable: (projectId, projectName) =>
      actions?.onAddDeliverable?.(projectId, projectName),
    canEdit: () => Boolean(canvasState?.canEdit),
    isCentral: () => Boolean(ui?.isCentral),
  });

  const modeAriaLabel = $derived.by(() => {
    if (data.mode === 'timeline') return 'Canvas da visão Timeline Fluxo';
    if (data.mode === 'tree') return 'Canvas da visão Árvore Progressiva';

    return 'Canvas da visão Constelação';
  });
</script>

{#if graph.nodes.length === 0}
  <EmptyState
    data={{
      title: 'Nenhum item para desenhar neste recorte',
      description: 'Ajuste os filtros de situação, pessoa ou tipos para ver os projetos no mapa.',
    }}
    ui={{ icon: Network }}
  />
{:else}
  <div class={cn('flex flex-col gap-3 lg:flex-row', canvasState?.isExpanded ? 'h-full' : 'h-160')}>
    <div
      role="region"
      aria-label={modeAriaLabel}
      class="rounded-surface bg-card shadow-card relative min-h-96 min-w-0 flex-1 overflow-hidden"
      style="--xy-background-color: transparent; --xy-edge-stroke: var(--muted-foreground); --xy-minimap-background-color: var(--card);"
    >
      <SvelteFlowProvider>
        <SvelteFlow
          bind:nodes
          bind:edges
          {nodeTypes}
          nodesConnectable={false}
          elementsSelectable={false}
          fitView
          minZoom={0.18}
          maxZoom={1.6}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={24} />
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            bgColor="var(--card)"
            maskColor="color-mix(in srgb, var(--muted-foreground) 14%, transparent)"
            nodeColor={miniMapNodeColor}
            class="rounded-box shadow-card hidden sm:block"
          />
          <FlowControls
            data={{ mode: data.mode, summaryText: graph.summaryText, fitKey }}
            state={{
              isCriticalOnly: criticalOnly,
              isAllLanesCollapsed: allLanesCollapsed,
              isAllTreeExpanded: allTreeExpanded,
              isCrossLinksVisible: showCrossLinks,
              isFullCanvas: Boolean(canvasState?.isFullCanvas),
            }}
            actions={{
              onToggleCritical: () => (criticalOnly = !criticalOnly),
              onToggleAllLanes: toggleAllLanes,
              onToggleAllTree: toggleAllTree,
              onToggleCrossLinks: () => (showCrossLinks = !showCrossLinks),
              onToggleFullscreen: actions?.onToggleFullscreen,
            }}
          />
        </SvelteFlow>
      </SvelteFlowProvider>
    </div>

    {#if selectedItem}
      <Inspector
        data={{ item: selectedItem, allItems }}
        ui={{ isCentral: ui?.isCentral }}
        state={{
          canEdit: canvasState?.canEdit,
          isIsolated: isolatedKey === selectedItem.key,
          isUpdatingStatus: canvasState?.isUpdatingStatus,
          isUpdatingDeadline: canvasState?.isUpdatingDeadline,
        }}
        actions={{
          onClose: handleCloseInspector,
          onSelectItem: (key) => {
            selectedKey = key;
            if (isolatedKey) isolatedKey = key;
          },
          onToggleIsolate: handleToggleIsolate,
          onEditDeliverable: actions?.onEditDeliverable,
          onDeliverableStatusChange: actions?.onDeliverableStatusChange,
          onTaskDueDateChange: actions?.onTaskDueDateChange,
        }}
      />
    {/if}
  </div>
{/if}
