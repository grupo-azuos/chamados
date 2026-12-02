<!--
  @component
  CARTÃO DE ITEM NO CANVAS — entrega, tarefa, chamado, PR, issue ou compromisso renderizado dentro
  das visões Timeline Fluxo, Árvore Progressiva e Constelação. Clicar abre o painel lateral de
  detalhes e transição rápida de status.
-->
<script lang="ts">
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import CheckSquare from '@lucide/svelte/icons/check-square';
  import CircleDot from '@lucide/svelte/icons/circle-dot';
  import Flag from '@lucide/svelte/icons/flag';
  import GitMerge from '@lucide/svelte/icons/git-merge';
  import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
  import LifeBuoy from '@lucide/svelte/icons/life-buoy';
  import { Handle, Position } from '@xyflow/svelte';

  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cn } from '$lib/utils/cn';
  import { type ProjectMapFlowWorkNodeData } from '$lib/utils/project-map-layouts.util';
  import { getProjectMapFlowContext } from './azuos-project-map-flow.context';

  let { data }: { data: ProjectMapFlowWorkNodeData } = $props();

  const ctx = getProjectMapFlowContext();

  const KIND_ICONS = {
    deliverable: Flag,
    task: CheckSquare,
    ticket: LifeBuoy,
    pr: GitPullRequest,
    issue: CircleDot,
    merge: GitMerge,
    release: GitMerge,
    deploy: GitMerge,
    maintenance: CalendarClock,
    schedule: CalendarClock,
  } as const;

  const item = $derived(data.item);
  const Icon = $derived(KIND_ICONS[item.kind]);
</script>

<button
  type="button"
  onclick={() => ctx?.onSelectItem(item.key)}
  aria-pressed={data.isSelected}
  aria-label={`${item.kindLabel} ${item.title} — ${item.statusLabel}`}
  class={cn(
    'rounded-box focus-visible:ring-ring/50 relative flex h-full w-full cursor-pointer flex-col overflow-hidden text-left transition-colors focus-visible:ring-3 focus-visible:outline-none',
    data.isDimmed ? 'bg-muted shadow-none' : 'bg-card shadow-card hover:bg-hover-veil',
    data.isSelected && 'ring-foreground shadow-xl ring-2',
  )}
>
  <Handle type="target" id="left" position={Position.Left} class="opacity-0" isConnectable={false} />
  <Handle type="source" id="left" position={Position.Left} class="opacity-0" isConnectable={false} />

  <div class={cn('flex min-h-0 flex-1 flex-col justify-between gap-1 px-3 py-2', data.isDimmed && 'opacity-40')}>
    <div class="flex items-center justify-between gap-1.5">
      <span class="text-muted-foreground flex min-w-0 items-center gap-1 text-xs">
        <Icon class="size-3 shrink-0" aria-hidden="true" />
        <span class="truncate font-mono">{item.ref}</span>
        <span aria-hidden="true">·</span>
        <span class="truncate">{item.kindLabel}</span>
      </span>
      <StatusBadge data={{ label: item.statusLabel }} ui={{ tone: item.statusTone, size: 'sm' }} />
    </div>

    <p class="text-foreground line-clamp-2 text-xs leading-snug font-semibold">
      {item.title}
    </p>

    <div class="flex items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-1.5">
        {#if item.deadlineLabel}
          <StatusBadge
            data={{ label: item.deadlineLabel }}
            ui={{ tone: item.deadlineTone, size: 'sm' }}
          />
        {:else if item.subtitle}
          <span class="text-muted-foreground truncate text-xs">{item.subtitle}</span>
        {/if}
      </div>

      {#if item.person}
        <span class="shrink-0" title={item.person.name}>
          <PersonAvatar name={item.person.name} personId={item.person.id} ui={{ size: 'sm' }} />
        </span>
      {/if}
    </div>
  </div>

  <!-- Faixa semântica inferior indicando o estado do item no fluxo. -->
  <span
    aria-hidden="true"
    class={cn('block h-1 w-full shrink-0', data.isDimmed && 'opacity-35')}
    style={`background-color: ${data.accentColor};`}
  ></span>

  <Handle type="target" id="right" position={Position.Right} class="opacity-0" isConnectable={false} />
  <Handle type="source" id="right" position={Position.Right} class="opacity-0" isConnectable={false} />
</button>
