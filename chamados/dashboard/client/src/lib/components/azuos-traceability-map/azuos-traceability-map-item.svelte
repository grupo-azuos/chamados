<!--
  @component
  UMA CAIXA no mapa de rastreabilidade: computador, departamento, pessoa (com a foto), chamado, peça
  ou tarefa — o ícone cheio na cor do tipo, o nome e o detalhe. O que está em aberto leva a bolinha
  que pulsa; o que é de antes (o responsável que já passou a máquina) fica apagado. Tudo leva de volta
  à Rastreabilidade: a pessoa e o departamento viram o ponto de partida; o resto abre num diálogo.
-->
<script lang="ts" module>
  import Archive from '@lucide/svelte/icons/archive';
  import Building2 from '@lucide/svelte/icons/building-2';
  import LifeBuoy from '@lucide/svelte/icons/life-buoy';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Package from '@lucide/svelte/icons/package';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import User from '@lucide/svelte/icons/user';
  import type { LucideIcon } from '@lucide/svelte';
  import { type TraceabilityNodeKind } from '@template/shared/schemas/traceability.schema';

  import { type AzuosCardTone } from '$lib/utils/card-tone.util';

  export const TRACEABILITY_ITEM_LOOK: Record<TraceabilityNodeKind, { icon: LucideIcon; tone: AzuosCardTone }> = {
    computer: { icon: Monitor, tone: 'blue' },
    department: { icon: Building2, tone: 'steel' },
    person: { icon: User, tone: 'plum' },
    ticket: { icon: LifeBuoy, tone: 'red' },
    part: { icon: Package, tone: 'copper' },
    inventory: { icon: Archive, tone: 'green' },
    disposal: { icon: Trash2, tone: 'slate' },
    task: { icon: ListChecks, tone: 'yellow' },
  };
</script>

<script lang="ts">
  import Hint from '$lib/components/azuos-hint/azuos-hint.svelte';
  import { Handle, Position } from '@xyflow/svelte';

  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import { TRACEABILITY_KIND_LABELS, type TraceabilityItemData } from '$lib/utils/traceability-map.util';

  let { data }: { data: TraceabilityItemData } = $props();

  const look = $derived(TRACEABILITY_ITEM_LOOK[data.kind]);
  const Icon = $derived(look.icon);
  const personId = $derived(data.kind === 'person' ? data.id.slice('person:'.length) : null);
  const BOX = 'rounded-box bg-card shadow-card relative flex h-full w-full items-center gap-2.5 px-3 text-left';
</script>

{#snippet body()}
  <!-- O ponto de saída padrão fica à direita (`id="right"`): o da esquerda (`id="left"`) só é usado
       explicitamente quando há ilhas diretas posicionadas à esquerda da pessoa ou do departamento. -->
  <Handle id="right" type="source" position={Position.Right} class="opacity-0" isConnectable={false} />
  {#if data.kind === 'person' || data.kind === 'department'}
    <Handle id="left" type="source" position={Position.Left} class="opacity-0" isConnectable={false} />
  {:else}
    <Handle id="left" type="target" position={Position.Left} class="opacity-0" isConnectable={false} />
  {/if}
  {#if data.kind === 'person'}
    <PersonAvatar name={data.label} avatarUrl={data.avatarUrl} {personId} ui={{ size: 'md' }} />
  {:else}
    <span aria-hidden="true" class={cn('rounded-icon inline-flex size-8 shrink-0 items-center justify-center', cardToneClasses(look.tone).dot)}>
      <Icon class="size-4" />
    </span>
  {/if}
  <span class="flex min-w-0 flex-col">
    <span class="text-foreground truncate text-sm font-semibold">{data.label}</span>
    <span class="text-muted-foreground truncate text-xs">
      {data.isPast ? 'Antes' : (data.sublabel ?? TRACEABILITY_KIND_LABELS[data.kind])}
    </span>
  </span>
  {#if data.isPending}
    <!-- A pendência é o selo vermelho que pulsa (padrão do grupo), não um ponto azul. -->
    <span aria-hidden="true" class="absolute -top-1 -right-1 flex size-2.5">
      <span class="bg-destructive-fill absolute inline-flex size-full rounded-full motion-safe:animate-ping"></span>
      <span class="bg-destructive-fill relative inline-flex size-2.5 rounded-full"></span>
    </span>
  {/if}
{/snippet}

{#if data.href}
  <Hint data={{ text: data.label }}>
    {#snippet child(props)}
      <a
        {...props}
        href={data.href}
        data-sveltekit-noscroll
        data-sveltekit-keepfocus
        aria-label={`${TRACEABILITY_KIND_LABELS[data.kind]}: ${data.label}`}
        class={cn(BOX, data.isPast && 'opacity-60', 'hover:bg-hover-veil focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none')}
      >
        {@render body()}
      </a>
    {/snippet}
  </Hint>
{:else}
  <Hint data={{ text: data.label }}>
    {#snippet child(props)}
      <div {...props} class={cn(BOX, data.isPast && 'opacity-60')}>{@render body()}</div>
    {/snippet}
  </Hint>
{/if}
