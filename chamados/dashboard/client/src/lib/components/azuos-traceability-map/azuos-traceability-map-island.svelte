<!--
  @component
  A ILHA no mapa de rastreabilidade: o fundo que junta uma máquina e o que passou por ela, ou um
  grupo de itens ligados diretamente à pessoa/departamento — e por onde se arrasta.
-->
<script lang="ts">
  import { type TraceabilityIslandData } from '$lib/utils/traceability-map.util';

  let { data }: { data: TraceabilityIslandData } = $props();
</script>

<div
  role="group"
  aria-label={data.heading ? data.title : `O que passou pelo computador ${data.title}`}
  class="rounded-surface bg-muted h-full w-full cursor-grab active:cursor-grabbing"
>
  {#if data.heading}
    <span class="text-muted-foreground pointer-events-none block px-5 pt-3 text-sm font-medium">
      {data.heading}
    </span>
  {/if}
</div>
