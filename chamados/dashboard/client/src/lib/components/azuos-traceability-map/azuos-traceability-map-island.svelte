<!--
  @component
  A ILHA no mapa de rastreabilidade: o fundo que junta uma máquina e o que passou por ela, ou um
  grupo de itens ligados diretamente à pessoa/departamento (em grade compacta, com cabeçalho e
  ponto de conexão próprio).
-->
<script lang="ts" module>
  import LifeBuoy from '@lucide/svelte/icons/life-buoy';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Package from '@lucide/svelte/icons/package';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import type { LucideIcon } from '@lucide/svelte';

  import { type AzuosCardTone } from '$lib/utils/card-tone.util';
  import { type TraceabilityFilterKey } from '$lib/utils/traceability-map.util';

  const CATEGORY_LOOK: Record<TraceabilityFilterKey, { icon: LucideIcon; tone: AzuosCardTone }> = {
    computer: { icon: Monitor, tone: 'blue' },
    ticket: { icon: LifeBuoy, tone: 'red' },
    stock: { icon: Package, tone: 'copper' },
    disposal: { icon: Trash2, tone: 'slate' },
    task: { icon: ListChecks, tone: 'yellow' },
  };
</script>

<script lang="ts">
  import { Handle, Position } from '@xyflow/svelte';

  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import { type TraceabilityIslandData } from '$lib/utils/traceability-map.util';

  let { data }: { data: TraceabilityIslandData } = $props();

  const look = $derived(data.category ? CATEGORY_LOOK[data.category] : null);
  const Icon = $derived(look?.icon ?? null);
</script>

<div
  role="group"
  aria-label={data.heading ? data.title : `O que passou pelo computador ${data.title}`}
  class="rounded-surface bg-muted relative h-full w-full"
>
  {#if data.side === 'left'}
    <Handle id="right" type="target" position={Position.Right} class="opacity-0" isConnectable={false} />
  {:else if data.side === 'right'}
    <Handle id="left" type="target" position={Position.Left} class="opacity-0" isConnectable={false} />
  {/if}
  {#if data.heading}
    <div class="pointer-events-none flex items-center gap-2 px-5 pt-3.5">
      {#if Icon && look}
        <span
          aria-hidden="true"
          class={cn('rounded-icon inline-flex size-5 shrink-0 items-center justify-center', cardToneClasses(look.tone).dot)}
        >
          <Icon class="size-3" />
        </span>
      {/if}
      <span class="text-foreground text-sm font-semibold">{data.heading}</span>
      {#if data.count !== undefined}
        <span class="text-muted-foreground text-xs font-medium tabular-nums">({data.count})</span>
      {/if}
    </div>
  {/if}
</div>
