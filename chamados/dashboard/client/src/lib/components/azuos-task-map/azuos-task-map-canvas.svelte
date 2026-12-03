<!--
  @component
  A ÁREA DO MAPA DOS VÍNCULOS (Svelte Flow): as ilhas, as caixas, as linhas, o minimapa e os
  controles padrão (`AzuosMapControls`). Soltar uma ilha avisa a tela (`onIslandMove`), que guarda
  o lugar. O mapa só reenquadra quando o conjunto de tarefas muda, preservando zoom e posição ao
  arrastar ilhas.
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
  import { type AzuosCardTone, cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import {
    type TaskMap,
    type TaskMapTargetData,
    type TaskMapTaskData,
    taskIdOfIsland,
  } from '$lib/utils/task-map.util';
  import IslandNode from './azuos-task-map-island.svelte';
  import PersonNode from './azuos-task-map-person.svelte';
  import TargetNode from './azuos-task-map-target.svelte';
  import TaskNode from './azuos-task-map-task.svelte';

  let {
    data,
    state: canvasState,
    actions,
  }: {
    data: { map: TaskMap; summaryText?: string };
    state: { isFullscreen: boolean };
    actions: {
      onIslandMove: (taskId: string, position: { x: number; y: number }) => void;
      onToggleFullscreen?: () => void;
    };
  } = $props();

  const nodeTypes = { island: IslandNode, person: PersonNode, task: TaskNode, target: TargetNode };

  const TARGET_TONES: Record<TaskMapTargetData['kind'], AzuosCardTone> = {
    ticket: 'red',
    computer: 'blue',
    part: 'copper',
    inventory_item: 'green',
    schedule_event: 'yellow',
    project: 'plum',
    project_deliverable: 'steel',
  };

  let nodes = $state.raw<Node[]>([]);
  let edges = $state.raw<Edge[]>([]);

  /* Reenquadra apenas quando muda o conjunto de tarefas ou o modo de tela cheia (arrastar uma
     ilha mantém o zoom e o enquadramento atuais de quem está mexendo). */
  const fitKey = $derived(
    `${canvasState.isFullscreen ? 'full' : 'in'}:${data.map.nodes
      .filter((node) => node.type === 'task')
      .map((node) => node.id)
      .join(',')}`,
  );

  $effect(() => {
    nodes = data.map.nodes.map((node) => ({ ...node, position: { ...node.position } }));
    edges = data.map.edges.map((edge) => ({ ...edge }));
  });

  function miniMapNodeColor(node: Node): string {
    if (node.type === 'island') return 'transparent';
    if (node.type === 'person') return cardToneClasses('plum').color;
    if (node.type === 'task') {
      const task = node.data as TaskMapTaskData;
      return cardToneClasses(task.hue).color;
    }
    if (node.type === 'target') {
      const target = node.data as TaskMapTargetData;
      return cardToneClasses(TARGET_TONES[target.kind]).color;
    }

    return 'var(--muted-foreground)';
  }
</script>

<!-- A área tem altura FIXA: o Svelte Flow ocupa 100% dela, e com só uma altura mínima o mapa
     nasce com zero e não desenha nada. -->
<div
  role="region"
  aria-label="Mapa dos vínculos das tarefas"
  class={cn('rounded-surface bg-card shadow-card overflow-hidden', canvasState.isFullscreen ? 'h-full' : 'h-160')}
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
      fitViewOptions={{ padding: 0.16 }}
      minZoom={0.18}
      maxZoom={1.6}
      proOptions={{ hideAttribution: true }}
      onnodedragstop={({ targetNode }) => {
        const taskId = targetNode ? taskIdOfIsland(targetNode.id) : null;
        if (taskId && targetNode) actions.onIslandMove(taskId, targetNode.position);
      }}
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
        state={{ isFullscreen: canvasState.isFullscreen }}
        actions={{ onToggleFullscreen: actions.onToggleFullscreen }}
      />
    </SvelteFlow>
  </SvelteFlowProvider>
</div>
