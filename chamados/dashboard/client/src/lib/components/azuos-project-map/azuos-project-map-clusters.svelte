<!--
  @component
  VISÃO EM CLUSTERS — grade leve e instantânea de cartões por projeto (ou por faixa de prazo).
  Cada cartão mostra o progresso, alertas de atraso/bloqueio, o foco atual do que está sendo feito
  agora e a lista escaneável de entregas, tarefas, chamados, PRs/issues e cronograma.
-->
<script lang="ts" module>
  import { type ProjectMapDeliverable } from '@template/shared/schemas/project-map.schema';

  import {
    type ProjectMapCluster,
    type ProjectMapDeadlineGroup,
    type ProjectMapGroupBy,
  } from '$lib/utils/project-map.util';

  export type AzuosProjectMapClustersProps = {
    data: {
      groupBy: ProjectMapGroupBy;
      clusters: ProjectMapCluster[];
      deadlineGroups: ProjectMapDeadlineGroup[];
    };
    ui?: { isCentral?: boolean };
    state?: { canEdit?: boolean };
    actions?: {
      onAddDeliverable?: (projectId: number, projectName: string) => void;
      onEditDeliverable?: (projectId: number, deliverable: ProjectMapDeliverable) => void;
    };
  };
</script>

<script lang="ts">
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import FolderCode from '@lucide/svelte/icons/folder-code';
  import Plus from '@lucide/svelte/icons/plus';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import ProgressBar from '$lib/components/azuos-progress-bar/azuos-progress-bar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import ItemRow from './azuos-project-map-item-row.svelte';

  let { data, ui, state: clusterState, actions }: AzuosProjectMapClustersProps = $props();

  let hoveredKey = $state<string | null>(null);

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
        cluster.overdueCount === 1
          ? '1 atrasado'
          : `${cluster.overdueCount} atrasados`,
      );
    }
    if (cluster.blockedCount > 0) {
      parts.push(
        cluster.blockedCount === 1
          ? '1 bloqueado'
          : `${cluster.blockedCount} bloqueados`,
      );
    }

    return parts.length > 0 ? parts.join(' · ') : null;
  }
</script>

{#if data.groupBy === 'project'}
  <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
    {#each data.clusters as cluster (cluster.project.id)}
      {@const alertText = alertSummaryOf(cluster)}
      <ContentCard
        data={{
          label: `Projeto ${cluster.project.name}`,
          title: cluster.project.name,
          meta: clusterMetaOf(cluster),
        }}
        ui={{
          icon: FolderCode,
          iconTone: cluster.tone,
          className: 'min-w-0',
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
          <div class="flex flex-col gap-3">
            <div class="flex flex-wrap items-center gap-3">
              <ProgressBar
                data={{
                  percentage: cluster.percentage,
                  done: cluster.done,
                  total: cluster.total,
                }}
                ui={{ itemLabel: 'itens do projeto', emptyLabel: 'Sem itens neste recorte', className: 'flex-1 min-w-36' }}
              />
              {#if cluster.project.responsibleName}
                <span class="flex items-center gap-1.5 text-xs text-muted-foreground">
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

            {#if cluster.items.length === 0}
              <p class="text-muted-foreground py-4 text-center text-xs">
                Nenhum item neste filtro para este projeto.
              </p>
            {:else}
              <ul class="divide-border divide-y">
                {#each cluster.items as item (item.key)}
                  <li class="py-0.5">
                    <ItemRow
                      data={{ item }}
                      ui={{ variant: 'row' }}
                      state={{
                        isHighlighted: hoveredKey === item.key,
                        isRelated: relatedSet.has(item.key),
                        canEditDeliverable: clusterState?.canEdit,
                      }}
                      actions={{
                        onHover: (key) => (hoveredKey = key),
                        onEditDeliverable: actions?.onEditDeliverable,
                      }}
                    />
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/snippet}
      </ContentCard>
    {/each}
  </div>
{:else}
  <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
    {#each data.deadlineGroups as group (group.key)}
      <ContentCard
        data={{
          label: `Faixa ${group.label}`,
          title: group.label,
          meta: group.hint,
        }}
        ui={{
          icon: CalendarClock,
          iconTone: group.tone,
          className: 'min-w-0',
          slot: 'project-map-deadline-group',
        }}
      >
        {#snippet tools()}
          <StatusBadge
            data={{ label: `${group.items.length} ${group.items.length === 1 ? 'item' : 'itens'}` }}
            ui={{ tone: group.tone, size: 'sm' }}
          />
        {/snippet}

        {#snippet body()}
          {#if group.items.length === 0}
            <p class="text-muted-foreground py-4 text-center text-xs">
              Nenhum item nesta faixa de prazo.
            </p>
          {:else}
            <ul class="divide-border divide-y">
              {#each group.items as item (item.key)}
                <li class="py-0.5">
                  <ItemRow
                    data={{ item, showProject: true }}
                    ui={{ variant: 'row' }}
                    state={{
                      isHighlighted: hoveredKey === item.key,
                      isRelated: relatedSet.has(item.key),
                      canEditDeliverable: clusterState?.canEdit,
                    }}
                    actions={{
                      onHover: (key) => (hoveredKey = key),
                      onEditDeliverable: actions?.onEditDeliverable,
                    }}
                  />
                </li>
              {/each}
            </ul>
          {/if}
        {/snippet}
      </ContentCard>
    {/each}
  </div>
{/if}
