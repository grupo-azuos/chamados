<!--
  @component
  CABEÇALHO DE PROJETO NO CANVAS — segue o padrão de card do sistema (sem faixa colorida lateral:
  superfície limpa `bg-card shadow-card` com ícone no tom do projeto). Atua como raia recolhível
  (Timeline Fluxo), ramo expansível (Árvore Progressiva) ou hub de projeto (Constelação).
-->
<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import FolderCode from '@lucide/svelte/icons/folder-code';
  import Plus from '@lucide/svelte/icons/plus';
  import { Handle, Position } from '@xyflow/svelte';

  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import { type ProjectMapFlowLaneNodeData } from '$lib/utils/project-map-layouts.util';
  import { getProjectMapFlowContext } from './azuos-project-map-flow.context';

  let { data }: { data: ProjectMapFlowLaneNodeData } = $props();

  const ctx = getProjectMapFlowContext();
  const cluster = $derived(data.cluster);
  const tone = $derived(cardToneClasses(cluster.tone));
  const isCollapsible = $derived(data.mode === 'timeline' || data.mode === 'tree');
  const toggleLabel = $derived.by(() => {
    if (data.mode === 'timeline') {
      return data.isCollapsed
        ? `Expandir raia ${cluster.project.name}`
        : `Recolher raia ${cluster.project.name}`;
    }

    return data.isCollapsed
      ? `Expandir projeto ${cluster.project.name}`
      : `Recolher projeto ${cluster.project.name}`;
  });
</script>

<div
  class={cn(
    'rounded-surface relative flex h-full w-full overflow-hidden',
    data.isDimmed ? 'bg-muted shadow-none' : 'bg-card shadow-card',
  )}
>
  <Handle type="target" id="left" position={Position.Left} class="opacity-0" isConnectable={false} />
  <Handle type="source" id="left" position={Position.Left} class="opacity-0" isConnectable={false} />

  <div class={cn('flex min-w-0 flex-1 flex-col justify-center gap-2 px-3 py-2.5', data.isDimmed && 'opacity-40')}>
    <div class="flex items-center justify-between gap-2">
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <span
          aria-hidden="true"
          class={cn(
            'rounded-icon inline-flex size-7 shrink-0 items-center justify-center shadow-xs',
            tone.dot,
          )}
          style={tone.style || undefined}
        >
          <FolderCode class="size-3.5 shrink-0" aria-hidden="true" />
        </span>

        {#if isCollapsible}
          <button
            type="button"
            onclick={() => ctx?.onToggleLane(cluster.project.id)}
            aria-expanded={!data.isCollapsed}
            aria-label={toggleLabel}
            class="text-foreground hover:text-primary focus-visible:ring-ring/50 rounded-control flex min-w-0 flex-1 cursor-pointer items-center gap-1 text-left text-xs font-semibold transition-colors focus-visible:ring-3 focus-visible:outline-none"
          >
            {#if data.isCollapsed}
              <ChevronRight class="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
            {:else}
              <ChevronDown class="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
            {/if}
            <span class="truncate">{cluster.project.name}</span>
          </button>
        {:else}
          <span class="text-foreground min-w-0 flex-1 truncate text-xs font-semibold">
            {cluster.project.name}
          </span>
        {/if}
      </div>

      {#if data.mode === 'tree' && data.isCollapsed}
        <span class="rounded-chip bg-muted text-muted-foreground shrink-0 px-1.5 py-0.5 text-xs font-medium tabular-nums">
          +{data.visibleCount}
        </span>
      {:else if ctx?.canEdit() && ctx?.onAddDeliverable && !data.isCollapsed}
        <button
          type="button"
          onclick={() => ctx.onAddDeliverable?.(cluster.project.id, cluster.project.name)}
          aria-label={`Nova entrega em ${cluster.project.name}`}
          title="Nova entrega"
          class="rounded-control bg-muted text-foreground hover:bg-hover-veil focus-visible:ring-ring/50 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center transition-colors focus-visible:ring-3 focus-visible:outline-none"
        >
          <Plus class="size-3.5" aria-hidden="true" />
        </button>
      {/if}
    </div>

    <div class="text-muted-foreground flex items-center justify-between gap-2 text-xs">
      <span class="truncate">
        {data.statusLabel}{cluster.project.responsibleName ? ` · ${cluster.project.responsibleName}` : ''}
      </span>
      {#if cluster.deadlineLabel && !data.isCollapsed}
        <StatusBadge
          data={{ label: cluster.deadlineLabel }}
          ui={{ tone: cluster.deadlineTone, size: 'sm' }}
        />
      {/if}
    </div>

    {#if !data.isCollapsed || data.mode === 'tree'}
      <div class="flex items-center gap-2">
        <div class="bg-muted h-1.5 min-w-0 flex-1 overflow-hidden rounded-full">
          <div
            class={cn('h-full rounded-full transition-all', tone.swatch)}
            style={`width: ${cluster.percentage}%; ${tone.style}`}
          ></div>
        </div>
        <span class="text-muted-foreground shrink-0 text-xs font-medium tabular-nums">
          {cluster.done}/{cluster.total} · {cluster.percentage}%
        </span>
      </div>
    {/if}
  </div>

  <Handle type="target" id="right" position={Position.Right} class="opacity-0" isConnectable={false} />
  <Handle type="source" id="right" position={Position.Right} class="opacity-0" isConnectable={false} />
</div>
