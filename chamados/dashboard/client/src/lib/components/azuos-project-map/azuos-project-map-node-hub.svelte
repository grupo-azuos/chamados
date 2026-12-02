<!--
  @component
  HUB PRINCIPAL DO CANVAS — segue o padrão de card do sistema (`bg-card shadow-card` com ícone
  cheio no sotaque da marca) na Árvore Progressiva e na Constelação, sintetizando o progresso
  consolidado do portfólio no recorte atual.
-->
<script lang="ts">
  import Network from '@lucide/svelte/icons/network';
  import { Handle, Position } from '@xyflow/svelte';

  import { type ProjectMapFlowHubNodeData } from '$lib/utils/project-map-layouts.util';

  let { data }: { data: ProjectMapFlowHubNodeData } = $props();
</script>

<div
  class="rounded-surface bg-card shadow-card relative flex h-full w-full flex-col justify-center gap-2 px-4 py-3"
>
  <Handle type="target" id="left" position={Position.Left} class="opacity-0" isConnectable={false} />
  <Handle type="source" id="left" position={Position.Left} class="opacity-0" isConnectable={false} />

  <div class="flex items-center gap-2.5">
    <span
      aria-hidden="true"
      class="rounded-icon bg-hue-blue text-on-hue inline-flex size-8 shrink-0 items-center justify-center shadow-xs"
    >
      <Network class="size-4 shrink-0" aria-hidden="true" />
    </span>
    <div class="min-w-0 flex-1">
      <span class="text-muted-foreground block truncate text-xs font-medium">{data.eyebrow}</span>
      <p class="text-foreground truncate text-sm font-semibold">{data.title}</p>
    </div>
  </div>

  <div class="flex items-center gap-2">
    <div class="bg-muted h-1.5 min-w-0 flex-1 overflow-hidden rounded-full">
      <div class="bg-hue-blue h-full rounded-full" style={`width: ${data.percentage}%;`}></div>
    </div>
    <span class="text-muted-foreground shrink-0 text-xs font-medium tabular-nums">
      {data.subtitle}
    </span>
  </div>

  <Handle type="target" id="right" position={Position.Right} class="opacity-0" isConnectable={false} />
  <Handle type="source" id="right" position={Position.Right} class="opacity-0" isConnectable={false} />
</div>
