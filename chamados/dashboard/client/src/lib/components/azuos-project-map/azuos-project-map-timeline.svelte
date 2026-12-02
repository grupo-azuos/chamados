<!--
  @component
  TIMELINE FLUXO — matriz nativa HTML/CSS com colunas de prazo no eixo X (Atrasados, Esta semana,
  Próximas entregas, Sem prazo, Concluídos) e raias recolhíveis por projeto no eixo Y. Sem canvas
  pesado: rola e responde instantaneamente mesmo com dezenas de projetos.
-->
<script lang="ts" module>
  import { type ProjectMapDeliverable } from '@template/shared/schemas/project-map.schema';

  import {
    type ProjectMapCluster,
    type ProjectMapDeadlineBucketKey,
    type ProjectMapTimelineColumn,
    type ProjectMapWorkItem,
  } from '$lib/utils/project-map.util';

  export type AzuosProjectMapTimelineProps = {
    data: {
      clusters: ProjectMapCluster[];
      columns: ProjectMapTimelineColumn[];
      itemsByProjectAndBucket: Record<
        number,
        Record<ProjectMapDeadlineBucketKey, ProjectMapWorkItem[]>
      >;
      collapsedProjectIds: number[];
    };
    ui?: { isCentral?: boolean };
    state?: { canEdit?: boolean };
    actions?: {
      onToggleLane?: (projectId: number) => void;
      onAddDeliverable?: (projectId: number, projectName: string) => void;
      onEditDeliverable?: (projectId: number, deliverable: ProjectMapDeliverable) => void;
    };
  };
</script>

<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Plus from '@lucide/svelte/icons/plus';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import ProgressBar from '$lib/components/azuos-progress-bar/azuos-progress-bar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import ItemRow from './azuos-project-map-item-row.svelte';

  let { data, ui, state: timelineState, actions }: AzuosProjectMapTimelineProps = $props();

  let hoveredKey = $state<string | null>(null);

  const collapsedSet = $derived(new Set(data.collapsedProjectIds));

  const relatedSet = $derived.by(() => {
    if (!hoveredKey) return new Set<string>();
    const allItems = data.clusters.flatMap((cluster) => cluster.items);
    const active = allItems.find((item) => item.key === hoveredKey);

    return new Set(active?.relatedKeys ?? []);
  });
</script>

<ContentCard
  data={{ label: 'Timeline Fluxo dos projetos', title: '' }}
  ui={{ className: 'min-w-0', slot: 'project-map-timeline' }}
>
  {#snippet body()}
    <div class="overflow-x-auto">
      <div class="flex min-w-max flex-col">
        <!-- Cabeçalho das colunas de prazo -->
        <div class="border-border flex border-b pb-3">
          <div class="w-64 shrink-0 pr-4">
            <p class="text-foreground text-sm font-semibold">Projetos</p>
            <p class="text-muted-foreground text-xs">Raias recolhíveis por sistema</p>
          </div>
          {#each data.columns as column (column.key)}
            <div class="w-64 shrink-0 px-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span
                    class={cn('size-2 rounded-full', cardToneClasses(column.tone).swatch)}
                    aria-hidden="true"
                  ></span>
                  <span class="text-foreground text-sm font-semibold">{column.label}</span>
                </div>
                <span class="text-muted-foreground text-xs tabular-nums">
                  {column.count} {column.count === 1 ? 'item' : 'itens'}
                </span>
              </div>
              <p class="text-muted-foreground mt-0.5 text-xs">{column.hint}</p>
            </div>
          {/each}
        </div>

        <!-- Raias de projeto -->
        <div class="divide-border divide-y">
          {#each data.clusters as cluster (cluster.project.id)}
            {@const isCollapsed = collapsedSet.has(cluster.project.id)}
            {@const buckets = data.itemsByProjectAndBucket[cluster.project.id]}
            <div class="flex py-3">
              <!-- Coluna fixa da raia do projeto -->
              <div class="flex w-64 shrink-0 flex-col gap-2 pr-4">
                <div class="flex items-start gap-1.5">
                  <button
                    type="button"
                    aria-label={isCollapsed
                      ? `Expandir raia ${cluster.project.name}`
                      : `Recolher raia ${cluster.project.name}`}
                    aria-expanded={!isCollapsed}
                    onclick={() => actions?.onToggleLane?.(cluster.project.id)}
                    class="control-icon-sm rounded-control text-muted-foreground hover:bg-hover-veil hover:text-foreground focus-visible:ring-ring/50 inline-flex shrink-0 items-center justify-center transition-colors focus-visible:ring-3 focus-visible:outline-none"
                  >
                    {#if isCollapsed}
                      <ChevronRight class="size-4" aria-hidden="true" />
                    {:else}
                      <ChevronDown class="size-4" aria-hidden="true" />
                    {/if}
                  </button>

                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <span
                        class={cn(
                          'size-2.5 shrink-0 rounded-full',
                          cardToneClasses(cluster.tone).swatch,
                        )}
                        aria-hidden="true"
                      ></span>
                      {#if ui?.isCentral}
                        <span class="text-foreground truncate text-sm font-semibold">
                          {cluster.project.name}
                        </span>
                      {:else}
                        <a
                          href={`/system/projects/${cluster.project.id}`}
                          class="text-foreground hover:text-primary truncate text-sm font-semibold hover:underline"
                        >
                          {cluster.project.name}
                        </a>
                      {/if}
                    </div>

                    {#if cluster.project.currentFocus && !isCollapsed}
                      <p class="text-muted-foreground mt-1 line-clamp-2 text-xs">
                        {cluster.project.currentFocus}
                      </p>
                    {/if}
                  </div>
                </div>

                <div class="flex flex-col gap-1.5 pl-9">
                  <ProgressBar
                    data={{
                      percentage: cluster.percentage,
                      done: cluster.done,
                      total: cluster.total,
                    }}
                    ui={{ showCount: true, itemLabel: 'itens do projeto', emptyLabel: 'Sem itens' }}
                  />

                  <div class="flex flex-wrap items-center gap-1.5">
                    {#if cluster.deadlineLabel}
                      <StatusBadge
                        data={{ label: cluster.deadlineLabel }}
                        ui={{ tone: cluster.deadlineTone, size: 'sm' }}
                      />
                    {/if}
                    {#if cluster.overdueCount > 0}
                      <span class="text-destructive text-xs font-medium">
                        {cluster.overdueCount} atrasado{cluster.overdueCount > 1 ? 's' : ''}
                      </span>
                    {/if}
                  </div>

                  {#if timelineState?.canEdit && actions?.onAddDeliverable && !isCollapsed}
                    <ActionButton
                      data={{ label: 'Entrega' }}
                      ui={{ variant: 'ghost', size: 'sm', icon: Plus, className: 'w-fit' }}
                      actions={{
                        onClick: () =>
                          actions?.onAddDeliverable?.(cluster.project.id, cluster.project.name),
                      }}
                    />
                  {/if}
                </div>
              </div>

              <!-- Células das colunas de prazo -->
              {#each data.columns as column (column.key)}
                {@const cellItems = buckets?.[column.key] ?? []}
                <div class="w-64 shrink-0 px-2">
                  {#if isCollapsed}
                    <div class="flex h-full items-center">
                      {#if cellItems.length > 0}
                        <StatusBadge
                          data={{
                            label: `${cellItems.length} ${cellItems.length === 1 ? 'item' : 'itens'}`,
                          }}
                          ui={{ tone: column.tone, size: 'sm' }}
                        />
                      {:else}
                        <span class="text-muted-foreground text-xs">—</span>
                      {/if}
                    </div>
                  {:else if cellItems.length === 0}
                    <div class="rounded-box bg-muted/40 flex h-full min-h-14 items-center justify-center px-3 py-2">
                      <span class="text-muted-foreground text-xs">—</span>
                    </div>
                  {:else}
                    <div class="flex flex-col gap-2">
                      {#each cellItems as item (item.key)}
                        <ItemRow
                          data={{ item }}
                          ui={{ variant: 'card' }}
                          state={{
                            isHighlighted: hoveredKey === item.key,
                            isRelated: relatedSet.has(item.key),
                            canEditDeliverable: timelineState?.canEdit,
                          }}
                          actions={{
                            onHover: (key) => (hoveredKey = key),
                            onEditDeliverable: actions?.onEditDeliverable,
                          }}
                        />
                      {/each}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          {/each}
        </div>
      </div>
    </div>
  {/snippet}
</ContentCard>
