<!--
  @component
  DETALHE EXPANDIDO DE UM CLUSTER (projeto inteiro ou faixa de prazo inteira) sobre
  `AzuosExpandableScreen`. Permite inspecionar todos os itens sem limite de prévia, buscar e
  filtrar por situação dentro do recorte, acompanhar o progresso e cadastrar/editar entregas.
-->
<script lang="ts" module>
  import { type ProjectMapDeliverable } from '@template/shared/schemas/project-map.schema';

  import {
    type ProjectMapCluster,
    type ProjectMapDeadlineGroup,
  } from '$lib/utils/project-map.util';

  export type AzuosProjectMapClusterDetailProps = {
    data: {
      cluster: ProjectMapCluster | null;
      deadlineGroup: ProjectMapDeadlineGroup | null;
    };
    ui?: { isCentral?: boolean };
    state?: { canEdit?: boolean; isUpdatingDeadline?: boolean };
    actions: {
      onClose: () => void;
      onAddDeliverable?: (projectId: number, projectName: string) => void;
      onEditDeliverable?: (projectId: number, deliverable: ProjectMapDeliverable) => void;
      onTaskDueDateChange?: (taskId: number, dueDate: string | null) => void;
    };
  };
</script>

<script lang="ts">
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import FolderCode from '@lucide/svelte/icons/folder-code';
  import Plus from '@lucide/svelte/icons/plus';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { matchesAdvancedSearch } from '@template/shared/domain/advanced-search.util';
  import { softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import ExpandableScreen from '$lib/components/azuos-expandable-screen/azuos-expandable-screen.svelte';
  import InputGroup from '$lib/components/azuos-input-group/azuos-input-group.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import ProgressBar from '$lib/components/azuos-progress-bar/azuos-progress-bar.svelte';
  import SegmentedControl from '$lib/components/azuos-segmented-control/azuos-segmented-control.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import {
    PROJECT_MAP_STATUS_OPTIONS,
    type ProjectMapStatusFilter,
    type ProjectMapWorkItem,
  } from '$lib/utils/project-map.util';
  import ItemRow from './azuos-project-map-item-row.svelte';

  let { data, ui, state: detailState, actions }: AzuosProjectMapClusterDetailProps = $props();

  let search = $state('');
  let statusFilter = $state<ProjectMapStatusFilter>('all');
  let hoveredKey = $state<string | null>(null);

  const isOpen = $derived(Boolean(data.cluster || data.deadlineGroup));
  const rawItems = $derived<ProjectMapWorkItem[]>(
    data.cluster?.items ?? data.deadlineGroup?.items ?? [],
  );

  /* Limpa busca local quando muda o projeto/grupo aberto. */
  $effect(() => {
    const _target = data.cluster?.project.id ?? data.deadlineGroup?.key ?? null;
    void _target;
    search = '';
    statusFilter = 'all';
    hoveredKey = null;
  });

  function matchesLocalStatus(item: ProjectMapWorkItem): boolean {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'overdue') return item.deadlineState === 'overdue';

    return item.status === statusFilter;
  }

  function matchesLocalSearch(item: ProjectMapWorkItem): boolean {
    if (!search.trim()) return true;

    return matchesAdvancedSearch(
      [
        item.title,
        item.ref,
        item.kindLabel,
        item.subtitle ?? '',
        item.person?.name ?? '',
        item.projectName,
      ],
      search,
    );
  }

  const visibleItems = $derived(
    rawItems.filter((item) => matchesLocalStatus(item) && matchesLocalSearch(item)),
  );

  const relatedSet = $derived.by(() => {
    if (!hoveredKey) return new Set<string>();
    const active = rawItems.find((item) => item.key === hoveredKey);

    return new Set(active?.relatedKeys ?? []);
  });

  const screenTitle = $derived(
    data.cluster?.project.name ?? data.deadlineGroup?.label ?? 'Detalhes do projeto',
  );

  const screenDescription = $derived.by(() => {
    if (data.cluster) {
      const parts = [softwareProjectStatusLabel(data.cluster.project.status)];
      if (data.cluster.project.responsibleName) parts.push(data.cluster.project.responsibleName);
      if (data.cluster.deadlineLabel) parts.push(`Previsão: ${data.cluster.deadlineLabel}`);
      return parts.join(' · ');
    }
    return data.deadlineGroup?.hint ?? '';
  });
</script>

<ExpandableScreen
  data={{ title: screenTitle, description: screenDescription }}
  state={{ isOpen }}
  actions={{ onClose: actions.onClose }}
>
  <div class="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
    {#if data.cluster}
      {@const cluster = data.cluster}
      <ContentCard
        data={{
          label: `Resumo de ${cluster.project.name}`,
          title: cluster.project.name,
          meta: `${cluster.done}/${cluster.total} concluídos (${cluster.percentage}%)`,
        }}
        ui={{ icon: FolderCode, iconTone: cluster.tone }}
      >
        {#snippet tools()}
          <div class="flex flex-wrap items-center gap-2">
            {#if !ui?.isCentral}
              <a
                href={`/system/projects/${cluster.project.id}`}
                class="control-sm rounded-button bg-muted text-foreground hover:bg-hover-veil focus-visible:ring-ring/50 inline-flex items-center px-3 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:outline-none"
              >
                Abrir página do projeto
              </a>
            {/if}
            {#if detailState?.canEdit && actions.onAddDeliverable}
              <ActionButton
                data={{ label: 'Nova entrega' }}
                ui={{ variant: 'secondary', size: 'sm', icon: Plus }}
                actions={{
                  onClick: () =>
                    actions.onAddDeliverable?.(cluster.project.id, cluster.project.name),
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
                ui={{
                  itemLabel: 'itens do projeto',
                  emptyLabel: 'Sem itens neste recorte',
                  className: 'min-w-40 flex-1',
                }}
              />
              {#if cluster.project.responsibleName}
                <span class="text-muted-foreground flex items-center gap-1.5 text-xs">
                  <PersonAvatar
                    name={cluster.project.responsibleName}
                    personId={cluster.project.responsibleId}
                    ui={{ size: 'sm' }}
                  />
                  <span>{cluster.project.responsibleName}</span>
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
          </div>
        {/snippet}
      </ContentCard>
    {:else if data.deadlineGroup}
      {@const group = data.deadlineGroup}
      <ContentCard
        data={{
          label: `Resumo de ${group.label}`,
          title: group.label,
          meta: group.hint,
        }}
        ui={{ icon: CalendarClock, iconTone: group.tone }}
      >
        {#snippet tools()}
          <StatusBadge
            data={{
              label: `${group.items.length} ${group.items.length === 1 ? 'item' : 'itens'}`,
            }}
            ui={{ tone: group.tone, size: 'sm' }}
          />
        {/snippet}
      </ContentCard>
    {/if}

    <!-- Busca e filtro rápido dentro do projeto/grupo expandido -->
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-60 flex-1">
        <InputGroup
          data={{
            label: 'Filtrar itens',
            name: 'expandedClusterSearch',
            value: search,
            placeholder: 'Buscar por título, código, tipo ou responsável',
          }}
          actions={{ onChange: (value) => (search = value) }}
        />
      </div>
      <SegmentedControl
        data={{ value: statusFilter, options: PROJECT_MAP_STATUS_OPTIONS }}
        ui={{ ariaLabel: 'Filtrar itens expandidos por situação' }}
        actions={{ onChange: (value) => (statusFilter = value as ProjectMapStatusFilter) }}
      />
    </div>

    <ContentCard
      data={{
        label: 'Todos os itens',
        title: `Itens (${visibleItems.length} de ${rawItems.length})`,
      }}
      ui={{ className: 'min-w-0' }}
    >
      {#snippet body()}
        {#if visibleItems.length === 0}
          <p class="text-muted-foreground py-6 text-center text-sm">
            Nenhum item encontrado com este filtro.
          </p>
        {:else}
          <ul class="divide-border divide-y">
            {#each visibleItems as item (item.key)}
              <li class="py-0.5">
                <ItemRow
                  data={{ item, showProject: Boolean(data.deadlineGroup) }}
                  ui={{ variant: 'row' }}
                  state={{
                    isHighlighted: hoveredKey === item.key,
                    isRelated: relatedSet.has(item.key),
                    canEditDeliverable: detailState?.canEdit,
                    canEditTaskDeadline: detailState?.canEdit,
                    isUpdatingDeadline: detailState?.isUpdatingDeadline,
                  }}
                  actions={{
                    onHover: (key) => (hoveredKey = key),
                    onEditDeliverable: actions.onEditDeliverable,
                    onTaskDueDateChange: actions.onTaskDueDateChange,
                  }}
                />
              </li>
            {/each}
          </ul>
        {/if}
      {/snippet}
    </ContentCard>
  </div>
</ExpandableScreen>
