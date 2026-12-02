<!--
  @component
  A ÁREA DO MAPA DE RASTREABILIDADE (Svelte Flow): as ilhas dos computadores, os grupos de vínculos
  diretos, as pessoas e os departamentos, minimapa e controles padrão (`AzuosMapControls`). Clona
  os nós por instância (para a tela normal e a expandida não dividirem estado) e reenquadra ao
  trocar filtro ou ponto de partida.
-->
<script lang="ts">
  import '@xyflow/svelte/dist/style.css';

  import {
    Background,
    type Edge,
    MiniMap,
    type Node,
    SvelteFlow,
    SvelteFlowProvider,
  } from '@xyflow/svelte';

  import MapControls from '$lib/components/azuos-map-controls/azuos-map-controls.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import {
    type TraceabilityItemData,
    type TraceabilityMap,
  } from '$lib/utils/traceability-map.util';
  import IslandNode from './azuos-traceability-map-island.svelte';
  import ItemNode, { TRACEABILITY_ITEM_LOOK } from './azuos-traceability-map-item.svelte';

  let {
    data,
    ui,
    state: canvasState,
    actions,
  }: {
    data: { map: TraceabilityMap; summaryText?: string };
    ui: { isExpanded: boolean };
    state?: { isFullCanvas?: boolean };
    actions: { onToggleFullscreen?: () => void };
  } = $props();

  const nodeTypes = { island: IslandNode, item: ItemNode };

  let nodes = $state.raw<Node[]>([]);
  let edges = $state.raw<Edge[]>([]);

  const fitKey = $derived(
    `${ui.isExpanded ? 'exp' : 'in'}:${canvasState?.isFullCanvas ? 'full' : 'bar'}:${data.map.nodes.map((node) => node.id).join(',')}`,
  );

  $effect(() => {
    nodes = data.map.nodes.map((node) => ({ ...node, position: { ...node.position } }));
    edges = data.map.edges.map((edge) => ({ ...edge }));
  });

  function miniMapNodeColor(node: Node): string {
    if (node.type === 'island') return 'transparent';
    const item = node.data as TraceabilityItemData;
    const look = TRACEABILITY_ITEM_LOOK[item.kind];

    return look ? cardToneClasses(look.tone).color : 'var(--muted-foreground)';
  }
</script>

<!-- Altura FIXA: o Svelte Flow ocupa 100% dela; com só uma altura mínima, nasce com zero. -->
<div
  role="region"
  aria-label="Mapa de rastreabilidade"
  class={cn('rounded-surface bg-card shadow-card overflow-hidden', ui.isExpanded ? 'h-full' : 'h-160')}
  style="--xy-background-color: transparent; --xy-edge-stroke: var(--muted-foreground); --xy-minimap-background-color: var(--card);"
>
  <SvelteFlowProvider>
    <SvelteFlow
      bind:nodes
      bind:edges
      {nodeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      fitView
      fitViewOptions={{ padding: 0.16 }}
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
      <MapControls
        data={{ summaryText: data.summaryText, fitKey }}
        state={{ isFullCanvas: Boolean(canvasState?.isFullCanvas) }}
        actions={{ onToggleFullscreen: actions.onToggleFullscreen }}
      />
    </SvelteFlow>
  </SvelteFlowProvider>
</div>
