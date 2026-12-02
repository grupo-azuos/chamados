<!--
  @component
  MOLDURA DE COLUNA CRONOLÓGICA — fundo visual de cada período/faixa de prazo na visão Timeline
  Fluxo (sempre omitindo colunas vazias).
-->
<script lang="ts">
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cn } from '$lib/utils/cn';
  import { type ProjectMapFlowColumnNodeData } from '$lib/utils/project-map-layouts.util';

  let { data }: { data: ProjectMapFlowColumnNodeData } = $props();
</script>

<div
  class={cn(
    'rounded-surface border-border pointer-events-none flex h-full w-full flex-col border',
    data.isHighlight ? 'bg-muted/85' : 'bg-muted/50',
  )}
>
  <div class="border-border flex h-16 items-start justify-between gap-2 border-b px-3.5 py-2.5">
    <div class="min-w-0">
      <p class="text-foreground truncate text-xs font-semibold">{data.label}</p>
      <p class="text-muted-foreground truncate text-xs">{data.hint}</p>
    </div>
    <StatusBadge
      data={{ label: `${data.count} ${data.count === 1 ? 'item' : 'itens'}` }}
      ui={{ tone: data.tone, size: 'sm' }}
    />
  </div>
</div>
