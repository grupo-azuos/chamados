<!--
  @component
  VISÃO EM CLUSTERS — grade leve e instantânea de cartões por projeto (ou por faixa de prazo).
  Todos os cartões de cada linha compartilham a mesma altura (`items-stretch` + `h-full` + rodapé
  fixado na base do `AzuosContentCard`), exibem prévia compacta (até `CLUSTER_PREVIEW_LIMIT` itens)
  e abrem o projeto/faixa completo em tela cheia (`AzuosProjectMapClusterDetail`).
-->
<script lang="ts" module>
  import { type ProjectMapDeliverable } from '@template/shared/schemas/project-map.schema';

  import {
    type ProjectMapCluster,
    type ProjectMapDeadlineBucketKey,
    type ProjectMapDeadlineGroup,
    type ProjectMapGroupBy,
  } from '$lib/utils/project-map.util';

  /** Quantos itens cada cartão mostra antes de pedir "Expandir" para a visão completa. */
  export const CLUSTER_PREVIEW_LIMIT = 5;

  export type AzuosProjectMapClustersProps = {
    data: {
      groupBy: ProjectMapGroupBy;
      clusters: ProjectMapCluster[];
      deadlineGroups: ProjectMapDeadlineGroup[];
    };
    ui?: { isCentral?: boolean };
    state?: { canEdit?: boolean; isUpdatingDeadline?: boolean };
    actions?: {
      onAddDeliverable?: (projectId: number, projectName: string) => void;
      onEditDeliverable?: (projectId: number, deliverable: ProjectMapDeliverable) => void;
      onTaskDueDateChange?: (taskId: number, dueDate: string | null) => void;
    };
  };
</script>

<script lang="ts">
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import FolderCode from '@lucide/svelte/icons/folder-code';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Plus from '@lucide/svelte/icons/plus';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import ProgressBar from '$lib/components/azuos-progress-bar/azuos-progress-bar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import ClusterDetail from './azuos-project-map-cluster-detail.svelte';
  import ItemRow from './azuos-project-map-item-row.svelte';

  let { data, ui, state: clusterState, actions }: AzuosProjectMapClustersProps = $props();

  let hoveredKey = $state<string | null>(null);
  let expandedProjectId = $state<number | null>(null);
  let expandedGroupKey = $state<ProjectMapDeadlineBucketKey | null>(null);

  const expandedCluster = $derived(
    expandedProjectId !== null
      ? (data.clusters.find((cluster) => cluster.project.id === expandedProjectId) ?? null)
      : null,
  );
  const expandedGroup = $derived(
    expandedGroupKey !== null
      ? (data.deadlineGroups.find((group) => group.key === expandedGroupKey) ?? null)
      : null,
  );

  const relatedSet = $derived.by(() => {
    if (!hoveredKey) return new Set<string>();
    const allItems = data.clusters.flatMap((cluster) => cluster.items);
    const active = allItems.find((item) => item.key === hoveredKey);

    return new Set(active?.relatedKeys ?? []);
  });

  function clusterMetaOf(cluster: ProjectMapCluster): string {
    const parts = [softwareProjectStatusLabel(cluster.project.status)];
    if (cluster.project.responsibleName) parts.push(cluster.project.responsibleName);
    if (cluster.deadlineLabel) parts.push(`Previsão: ${cluster.deadlineLabel}`);

    return parts.join(' · ');
  }

  function alertSummaryOf(cluster: ProjectMapCluster): string | null {
    const parts: string[] = [];
    if (cluster.overdueCount > 0) {
      parts.push(
        cluster.overdueCount === 1 ? '1 atrasado' : `${cluster.overdueCount} atrasados`,
      );
    }
    if (cluster.blockedCount > 0) {
      parts.push(
        cluster.blockedCount === 1 ? '1 bloqueado' : `${cluster.blockedCount} bloqueados`,
      );
    }

    return parts.length > 0 ? parts.join(' · ') : null;
  }

  function previewSummaryOf(shown: number, total: number): string {
    if (total === 0) return 'Nenhum item neste filtro';
    if (total > shown) return `Mostrando ${shown} de ${total} itens`;

    return `${total} ${total === 1 ? 'item' : 'itens'}`;
  }

  function expandButtonLabelOf(total: number, noun: 'projeto' | 'faixa'): string {
    const remaining = total - CLUSTER_PREVIEW_LIMIT;
    if (remaining > 0) return `Expandir ${noun} (+${remaining})`;

    return `Expandir ${noun}`;
  }
</script>

{#if data.groupBy === 'project'}
  <div class="grid grid-cols-1 items-stretch gap-4 pb-2 xl:grid-cols-2">
    {#each data.clusters as cluster (cluster.project.id)}
      {@const alertText = alertSummaryOf(cluster)}
      {@const previewItems = cluster.items.slice(0, CLUSTER_PREVIEW_LIMIT)}
      <ContentCard
        data={{
          label: `Projeto ${cluster.project.name}`,
          title: cluster.project.name,
          meta: clusterMetaOf(cluster),
          footer: {
            title: previewSummaryOf(previewItems.length, cluster.items.length),
          },
        }}
        ui={{
          icon: FolderCode,
          iconTone: cluster.tone,
          className: 'h-full min-w-0',
          isBodyFilling: true,
          slot: 'project-map-cluster',
        }}
      >
        {#snippet tools()}
          <div class="flex flex-wrap items-center justify-end gap-2">
            <div class="text-right">
              <p class="text-foreground text-xs font-semibold tabular-nums">
                {cluster.done}/{cluster.total} · {cluster.percentage}%
              </p>
              {#if alertText}
                <p class="text-destructive text-xs font-medium">{alertText}</p>
              {/if}
            </div>
            {#if !ui?.isCentral}
              <a
                href={`/system/projects/${cluster.project.id}`}
                class="control-sm rounded-button bg-muted text-foreground hover:bg-hover-veil focus-visible:ring-ring/50 inline-flex items-center px-2.5 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:outline-none"
              >
                Ver projeto
              </a>
            {/if}
            {#if clusterState?.canEdit && actions?.onAddDeliverable}
              <ActionButton
                data={{ label: 'Entrega' }}
                ui={{ variant: 'secondary', size: 'sm', icon: Plus }}
                actions={{
                  onClick: () =>
                    actions?.onAddDeliverable?.(cluster.project.id, cluster.project.name),
                }}
              />
            {/if}
          </div>
        {/snippet}

        {#snippet body()}
          <div class="flex flex-1 flex-col gap-3">
            <div class="flex flex-wrap items-center gap-3">
              <ProgressBar
                data={{
                  percentage: cluster.percentage,
                  done: cluster.done,
                  total: cluster.total,
                }}
                ui={{
                  itemLabel: 'itens do projeto',
                  emptyLabel: 'Sem itens neste recorte',
                  className: 'min-w-36 flex-1',
                }}
              />
              {#if cluster.project.responsibleName}
                <span class="text-muted-foreground flex items-center gap-1.5 text-xs">
                  <PersonAvatar
                    name={cluster.project.responsibleName}
                    personId={cluster.project.responsibleId}
                    ui={{ size: 'sm' }}
                  />
                </span>
              {/if}
              {#if cluster.deadlineLabel}
                <StatusBadge
                  data={{ label: `Previsão: ${cluster.deadlineLabel}` }}
                  ui={{ tone: cluster.deadlineTone, size: 'sm' }}
                />
              {/if}
            </div>

            {#if cluster.project.currentFocus}
              <div class="rounded-box bg-muted flex items-start gap-2 px-3 py-2 text-xs">
                <Sparkles class="text-primary mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <p class="text-foreground leading-relaxed">
                  <span class="font-semibold">Foco atual:</span>
                  {cluster.project.currentFocus}
                </p>
              </div>
            {/if}

            {#if previewItems.length === 0}
              <p class="text-muted-foreground flex flex-1 items-center justify-center py-4 text-center text-xs">
                Nenhum item neste filtro para este projeto.
              </p>
            {:else}
              <ul class="divide-border flex-1 divide-y">
                {#each previewItems as item (item.key)}
                  <li class="py-0.5">
                    <ItemRow
                      data={{ item }}
                      ui={{ variant: 'row' }}
                      state={{
                        isHighlighted: hoveredKey === item.key,
                        isRelated: relatedSet.has(item.key),
                        canEditDeliverable: clusterState?.canEdit,
                        canEditTaskDeadline: clusterState?.canEdit,
                        isUpdatingDeadline: clusterState?.isUpdatingDeadline,
                      }}
                      actions={{
                        onHover: (key) => (hoveredKey = key),
                        onEditDeliverable: actions?.onEditDeliverable,
                        onTaskDueDateChange: actions?.onTaskDueDateChange,
                      }}
                    />
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/snippet}

        {#snippet footerActions()}
          {#if cluster.items.length > 0}
            <ActionButton
              data={{ label: expandButtonLabelOf(cluster.items.length, 'projeto') }}
              ui={{ variant: 'secondary', size: 'sm', icon: Maximize2 }}
              actions={{
                onClick: () => {
                  expandedGroupKey = null;
                  expandedProjectId = cluster.project.id;
                },
              }}
            />
          {/if}
        {/snippet}
      </ContentCard>
    {/each}
  </div>
{:else}
  <div class="grid grid-cols-1 items-stretch gap-4 pb-2 xl:grid-cols-2">
    {#each data.deadlineGroups as group (group.key)}
      {@const previewItems = group.items.slice(0, CLUSTER_PREVIEW_LIMIT)}
      <ContentCard
        data={{
          label: `Faixa ${group.label}`,
          title: group.label,
          meta: group.hint,
          footer: {
            title: previewSummaryOf(previewItems.length, group.items.length),
          },
        }}
        ui={{
          icon: CalendarClock,
          iconTone: group.tone,
          className: 'h-full min-w-0',
          isBodyFilling: true,
          slot: 'project-map-deadline-group',
        }}
      >
        {#snippet tools()}
          <StatusBadge
            data={{
              label: `${group.items.length} ${group.items.length === 1 ? 'item' : 'itens'}`,
            }}
            ui={{ tone: group.tone, size: 'sm' }}
          />
        {/snippet}

        {#snippet body()}
          {#if previewItems.length === 0}
            <p class="text-muted-foreground flex flex-1 items-center justify-center py-4 text-center text-xs">
              Nenhum item nesta faixa de prazo.
            </p>
          {:else}
            <ul class="divide-border flex-1 divide-y">
              {#each previewItems as item (item.key)}
                <li class="py-0.5">
                  <ItemRow
                    data={{ item, showProject: true }}
                    ui={{ variant: 'row' }}
                    state={{
                      isHighlighted: hoveredKey === item.key,
                      isRelated: relatedSet.has(item.key),
                      canEditDeliverable: clusterState?.canEdit,
                      canEditTaskDeadline: clusterState?.canEdit,
                      isUpdatingDeadline: clusterState?.isUpdatingDeadline,
                    }}
                    actions={{
                      onHover: (key) => (hoveredKey = key),
                      onEditDeliverable: actions?.onEditDeliverable,
                      onTaskDueDateChange: actions?.onTaskDueDateChange,
                    }}
                  />
                </li>
              {/each}
            </ul>
          {/if}
        {/snippet}

        {#snippet footerActions()}
          {#if group.items.length > 0}
            <ActionButton
              data={{ label: expandButtonLabelOf(group.items.length, 'faixa') }}
              ui={{ variant: 'secondary', size: 'sm', icon: Maximize2 }}
              actions={{
                onClick: () => {
                  expandedProjectId = null;
                  expandedGroupKey = group.key;
                },
              }}
            />
          {/if}
        {/snippet}
      </ContentCard>
    {/each}
  </div>
{/if}

<ClusterDetail
  data={{ cluster: expandedCluster, deadlineGroup: expandedGroup }}
  ui={{ isCentral: ui?.isCentral }}
  state={{
    canEdit: clusterState?.canEdit,
    isUpdatingDeadline: clusterState?.isUpdatingDeadline,
  }}
  actions={{
    onClose: () => {
      expandedProjectId = null;
      expandedGroupKey = null;
    },
    onAddDeliverable: actions?.onAddDeliverable,
    onEditDeliverable: actions?.onEditDeliverable,
    onTaskDueDateChange: actions?.onTaskDueDateChange,
  }}
/>
