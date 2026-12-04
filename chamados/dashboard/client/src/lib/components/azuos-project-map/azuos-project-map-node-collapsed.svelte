<!--
  @component
  PÍLULA DE RAIA RECOLHIDA — quando o usuário recolhe um projeto na Timeline Fluxo, cada coluna com
  itens mostra este contador clicável que reabre a raia.
-->
<script lang="ts">
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import { type ProjectMapFlowCollapsedNodeData } from '$lib/utils/project-map-layouts.util';
  import { getProjectMapFlowContext } from './azuos-project-map-flow.context';

  let { data }: { data: ProjectMapFlowCollapsedNodeData } = $props();

  const ctx = getProjectMapFlowContext();
  const tone = $derived(cardToneClasses(data.tone));
</script>

<button
  type="button"
  onclick={() => ctx?.onToggleLane(data.projectId)}
  aria-label={`Expandir ${data.count} ${data.count === 1 ? 'item' : 'itens'} de ${data.projectName}`}
  class={cn(
    'rounded-full focus-visible:ring-ring/50 flex h-full w-full cursor-pointer items-center justify-center gap-2 px-3 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:outline-none',
    data.isDimmed
      ? 'bg-muted text-muted-foreground shadow-none'
      : 'bg-card text-foreground shadow-card hover:bg-hover-veil',
  )}
>
  <span aria-hidden="true" class={cn('size-2 rounded-full', tone.swatch)} style={tone.style || undefined}></span>
  <span class="tabular-nums">{data.count} {data.count === 1 ? 'item' : 'itens'}</span>
</button>
