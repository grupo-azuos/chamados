<!--
  @component
  A ÁREA DO MAPA DE RASTREABILIDADE (Svelte Flow): as ilhas dos computadores, os grupos de vínculos
  diretos, as pessoas e os departamentos, e as linhas. Clona os nós por instância (para a tela
  normal e a expandida não dividirem estado) e reenquadra ao trocar filtro ou ponto de partida.
-->
<script lang="ts">
  import '@xyflow/svelte/dist/style.css';

  import { Background, type Edge, type Node, SvelteFlow, SvelteFlowProvider } from '@xyflow/svelte';

  import ZoomControls from '$lib/components/azuos-task-map/azuos-task-map-zoom.svelte';
  import { cn } from '$lib/utils/cn';
  import { type TraceabilityMap } from '$lib/utils/traceability-map.util';
  import AutoFit from './azuos-traceability-map-autofit.svelte';
  import IslandNode from './azuos-traceability-map-island.svelte';
  import ItemNode from './azuos-traceability-map-item.svelte';

  let {
    data,
    ui,
    actions,
  }: {
    data: { map: TraceabilityMap };
    ui: { isExpanded: boolean };
    actions: { onExpand?: () => void };
  } = $props();

  const nodeTypes = { island: IslandNode, item: ItemNode };

  let nodes = $state.raw<Node[]>([]);
  let edges = $state.raw<Edge[]>([]);

  const fitKey = $derived(
    `${ui.isExpanded ? 'exp' : 'in'}:${data.map.nodes.map((node) => node.id).join(',')}`,
  );

  $effect(() => {
    nodes = data.map.nodes.map((node) => ({ ...node, position: { ...node.position } }));
    edges = data.map.edges.map((edge) => ({ ...edge }));
  });
</script>

<!-- Altura FIXA: o Svelte Flow ocupa 100% dela; com só uma altura mínima, nasce com zero. -->
<div
  role="region"
  aria-label="Mapa de rastreabilidade"
  class={cn('rounded-surface bg-card shadow-card overflow-hidden', ui.isExpanded ? 'h-full' : 'h-160')}
  style="--xy-background-color: transparent; --xy-edge-stroke: var(--muted-foreground);"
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
      fitViewOptions={{ padding: 0.12 }}
      minZoom={0.15}
      proOptions={{ hideAttribution: true }}
    >
      <Background gap={24} />
      <AutoFit {fitKey} />
      <ZoomControls actions={{ onExpand: actions.onExpand }} />
    </SvelteFlow>
  </SvelteFlowProvider>
</div>
