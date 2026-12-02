<!--
  @component
  HUB PRINCIPAL DO CANVAS — ponto central de alto contraste na Árvore Progressiva e na Constelação,
  sintetizando o progresso consolidado do portfólio no recorte atual.
-->
<script lang="ts">
  import { Handle, Position } from '@xyflow/svelte';

  import { type ProjectMapFlowHubNodeData } from '$lib/utils/project-map-layouts.util';

  let { data }: { data: ProjectMapFlowHubNodeData } = $props();
</script>

<div
  class="rounded-surface bg-foreground text-background shadow-xl relative flex h-full w-full flex-col justify-center gap-1 px-4 py-3"
>
  <Handle type="target" id="left" position={Position.Left} class="opacity-0" isConnectable={false} />
  <Handle type="source" id="left" position={Position.Left} class="opacity-0" isConnectable={false} />

  <span class="text-background/70 truncate text-xs font-medium">{data.eyebrow}</span>
  <p class="truncate text-sm font-semibold">{data.title}</p>
  <span class="text-background/80 truncate text-xs tabular-nums">{data.subtitle}</span>

  <div class="bg-background/20 mt-1 h-1.5 w-full overflow-hidden rounded-full">
    <div class="bg-background h-full rounded-full" style={`width: ${data.percentage}%;`}></div>
  </div>

  <Handle type="target" id="right" position={Position.Right} class="opacity-0" isConnectable={false} />
  <Handle type="source" id="right" position={Position.Right} class="opacity-0" isConnectable={false} />
</div>
