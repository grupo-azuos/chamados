<!--
  @component
  VISÃO ROADMAP GANTT — cronograma horizontal por projeto com janela configurável de 1 mês (padrão),
  2 meses, 3 meses ou período personalizado, linha vertical de hoje, barras de duração
  (`startDate → dueDate`), marcos de prazo (`targetDate` e entregas com data única) e painel lateral
  de detalhes ao clicar em qualquer barra ou item sem data.
-->
<script lang="ts" module>
  import { type ProjectDeliverableStatus } from '@template/shared/domain/software-project.util';
  import { type ProjectMapDeliverable } from '@template/shared/schemas/project-map.schema';

  import { type ProjectMapView } from '$lib/utils/project-map.util';

  export type AzuosProjectMapGanttProps = {
    data: {
      view: ProjectMapView;
      todayIso?: string;
    };
    ui?: {
      isCentral?: boolean;
    };
    state?: {
      canEdit?: boolean;
      isFullscreen?: boolean;
      isUpdatingStatus?: boolean;
      isUpdatingDeadline?: boolean;
    };
    actions?: {
      onToggleFullscreen?: () => void;
      onAddDeliverable?: (projectId: number, projectName: string) => void;
      onEditDeliverable?: (projectId: number, deliverable: ProjectMapDeliverable) => void;
      onDeliverableStatusChange?: (
        projectId: number,
        deliverableId: number,
        status: ProjectDeliverableStatus,
      ) => void;
      onTaskDueDateChange?: (taskId: number, dueDate: string | null) => void;
    };
  };
</script>

<script lang="ts">
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Flag from '@lucide/svelte/icons/flag';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import Plus from '@lucide/svelte/icons/plus';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import DateRangeField, {
    type AzuosDateRange,
  } from '$lib/components/azuos-date-range-field/azuos-date-range-field.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import SegmentedControl from '$lib/components/azuos-segmented-control/azuos-segmented-control.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import { formatShortDate } from '$lib/utils/project-map.util';
  import {
    buildGanttData,
    GANTT_RANGE_OPTIONS,
    type GanttRangePreset,
    statusColorOf,
  } from '$lib/utils/project-map-layouts.util';
  import Inspector from './azuos-project-map-inspector.svelte';

  let { data, ui, state: ganttState, actions }: AzuosProjectMapGanttProps = $props();

  let rangePreset = $state<GanttRangePreset>('1m');
  let customRange = $state<AzuosDateRange>({ from: null, to: null });
  let collapsedProjectIds = $state<number[]>([]);
  let showUndated = $state(false);
  let selectedKey = $state<string | null>(null);

  const gantt = $derived(
    buildGanttData(data.view, {
      todayIso: data.todayIso,
      preset: rangePreset,
      customRange,
    }),
  );
  const allItems = $derived(data.view.clusters.flatMap((cluster) => cluster.items));
  const selectedItem = $derived(
    selectedKey ? (allItems.find((item) => item.key === selectedKey) ?? null) : null,
  );
  const allUndated = $derived(
    data.view.clusters.flatMap((cluster) =>
      cluster.items.filter((item) => !item.dueDate && !item.eventDate && !item.startDate),
    ),
  );

  function toggleProject(projectId: number) {
    collapsedProjectIds = collapsedProjectIds.includes(projectId)
      ? collapsedProjectIds.filter((id) => id !== projectId)
      : [...collapsedProjectIds, projectId];
  }
</script>

<div class={cn('flex flex-col gap-3 lg:flex-row', ganttState?.isFullscreen && 'h-full')}>
  <div
    role="region"
    aria-label="Roadmap Gantt dos projetos"
    class="rounded-surface bg-card shadow-card flex min-w-0 flex-1 flex-col overflow-hidden"
  >
    <!-- Cabeçalho do Gantt: seletor de período (1m, 2m, 3m ou Personalizado) + resumo + legenda -->
    <div class="border-border flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
      <div class="flex flex-wrap items-center gap-2.5">
        <SegmentedControl
          data={{ value: rangePreset, options: GANTT_RANGE_OPTIONS }}
          ui={{ ariaLabel: 'Período do Roadmap Gantt' }}
          actions={{ onChange: (value) => (rangePreset = value as GanttRangePreset) }}
        />

        {#if rangePreset === 'custom'}
          <DateRangeField
            data={{ label: 'Período do Gantt', name: 'ganttCustomRange', value: customRange }}
            ui={{ placeholder: 'Escolher datas', className: 'w-64', isLabelHidden: true }}
            actions={{ onChange: (value) => (customRange = value) }}
          />
        {/if}

        <span class="text-muted-foreground text-xs font-medium tabular-nums">
          {formatShortDate(gantt.startIso)} – {formatShortDate(gantt.endIso)} · {gantt.datedCount}
          {gantt.datedCount === 1 ? 'item no período' : 'itens no período'}
          {#if gantt.outsideWindowCount > 0}
            · {gantt.outsideWindowCount} fora
          {/if}
        </span>
      </div>

      <div class="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
        <span class="inline-flex items-center gap-1.5">
          <span aria-hidden="true" class="bg-hue-red size-2 rounded-full"></span>
          Atrasado / Bloqueado
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span aria-hidden="true" class="bg-hue-blue size-2 rounded-full"></span>
          Em andamento
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span aria-hidden="true" class="bg-hue-yellow size-2 rounded-full"></span>
          Revisão
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span aria-hidden="true" class="bg-hue-green size-2 rounded-full"></span>
          Concluído
        </span>

        {#if actions?.onToggleFullscreen}
          <ActionButton
            data={{ label: ganttState?.isFullscreen ? 'Sair da tela cheia' : 'Tela cheia' }}
            ui={{
              variant: 'ghost',
              size: 'sm',
              icon: ganttState?.isFullscreen ? Minimize2 : Maximize2,
            }}
            actions={{ onClick: actions.onToggleFullscreen }}
          />
        {/if}
      </div>
    </div>

    {#if gantt.rows.length === 0}
      <div class="flex flex-1 flex-col items-center justify-center gap-3 p-6">
        <EmptyState
          data={{
            title: 'Nenhum item datado neste período',
            description:
              gantt.outsideWindowCount > 0
                ? `Há ${gantt.outsideWindowCount} ${gantt.outsideWindowCount === 1 ? 'item' : 'itens'} em outras datas. Amplie a janela ou escolha um período personalizado.`
                : 'Ajuste os filtros ou cadastre prazos para exibir a linha do tempo.',
          }}
          ui={{ icon: CalendarClock }}
        />
        {#if gantt.outsideWindowCount > 0 && rangePreset !== '3m'}
          <ActionButton
            data={{ label: 'Ver últimos e próximos 3 meses' }}
            ui={{ variant: 'secondary', size: 'sm' }}
            actions={{ onClick: () => (rangePreset = '3m') }}
          />
        {/if}
      </div>
    {:else}
      <div class="min-h-0 flex-1 overflow-x-auto overflow-y-auto">
        <div class="min-w-160">
          <!-- Cabeçalho de semanas -->
          <div class="border-border bg-muted sticky top-0 z-30 flex border-b">
            <div
              class="border-border text-muted-foreground bg-muted sticky left-0 z-40 w-64 shrink-0 border-r px-4 py-2 text-xs font-semibold"
            >
              Projeto / Item
            </div>
            <div class="relative flex-1">
              <div class="relative h-9">
                {#each gantt.ticks as tick (tick.iso)}
                  <div
                    class="border-border text-muted-foreground absolute top-0 bottom-0 flex items-center border-l px-2 text-xs font-medium tabular-nums"
                    style={`left: ${tick.leftPct}%; width: ${tick.widthPct}%;`}
                  >
                    {tick.label}
                  </div>
                {/each}
                {#if gantt.todayPct !== null}
                  <div
                    class="bg-destructive text-destructive-foreground rounded-chip pointer-events-none absolute top-1 z-10 -translate-x-1/2 px-1.5 py-0.5 text-xs font-semibold"
                    style={`left: ${gantt.todayPct}%;`}
                  >
                    Hoje
                  </div>
                {/if}
              </div>
            </div>
          </div>

          <!-- Linhas por projeto -->
          {#each gantt.rows as row (row.cluster.project.id)}
            {@const isCollapsed = collapsedProjectIds.includes(row.cluster.project.id)}
            {@const tone = cardToneClasses(row.cluster.tone)}

            <div class="border-border border-b">
              <!-- Cabeçalho do projeto no Gantt -->
              <div class="bg-muted/40 flex items-stretch">
                <div
                  class="border-border bg-muted sticky left-0 z-20 flex w-64 shrink-0 items-center justify-between gap-2 border-r px-3 py-2"
                >
                  <button
                    type="button"
                    onclick={() => toggleProject(row.cluster.project.id)}
                    aria-expanded={!isCollapsed}
                    aria-label={`${isCollapsed ? 'Expandir' : 'Recolher'} projeto ${row.cluster.project.name} no Gantt`}
                    class="text-foreground hover:text-primary focus-visible:ring-ring/50 rounded-control flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-xs font-semibold focus-visible:ring-3 focus-visible:outline-none"
                  >
                    {#if isCollapsed}
                      <ChevronRight class="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
                    {:else}
                      <ChevronDown class="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
                    {/if}
                    <span
                      aria-hidden="true"
                      class={cn('size-2 shrink-0 rounded-full', tone.swatch)}
                      style={tone.style || undefined}
                    ></span>
                    <span class="truncate">{row.cluster.project.name}</span>
                  </button>

                  <div class="flex shrink-0 items-center gap-1.5">
                    <span class="text-muted-foreground text-xs tabular-nums">
                      {row.cluster.percentage}%
                    </span>
                    {#if ganttState?.canEdit && actions?.onAddDeliverable}
                      <button
                        type="button"
                        onclick={() =>
                          actions?.onAddDeliverable?.(row.cluster.project.id, row.cluster.project.name)}
                        aria-label={`Nova entrega em ${row.cluster.project.name}`}
                        class="rounded-control bg-card text-foreground hover:bg-hover-veil focus-visible:ring-ring/50 inline-flex size-6 cursor-pointer items-center justify-center focus-visible:ring-3 focus-visible:outline-none"
                      >
                        <Plus class="size-3.5" aria-hidden="true" />
                      </button>
                    {/if}
                  </div>
                </div>

                <div class="relative flex-1 py-2">
                  {#each gantt.ticks as tick (tick.iso)}
                    <span
                      aria-hidden="true"
                      class="border-border/60 pointer-events-none absolute top-0 bottom-0 border-l"
                      style={`left: ${tick.leftPct}%;`}
                    ></span>
                  {/each}
                  {#if gantt.todayPct !== null}
                    <span
                      aria-hidden="true"
                      class="bg-destructive pointer-events-none absolute top-0 bottom-0 z-10 w-0.5"
                      style={`left: ${gantt.todayPct}%;`}
                    ></span>
                  {/if}
                  {#if row.targetPct !== null && row.targetDateIso}
                    <span
                      title={`Previsão do projeto: ${formatShortDate(row.targetDateIso)}`}
                      class="rounded-chip bg-foreground text-background absolute top-1/2 z-10 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 px-2 py-0.5 text-xs font-semibold tabular-nums"
                      style={`left: ${row.targetPct}%;`}
                    >
                      <Flag class="size-3" aria-hidden="true" />
                      {formatShortDate(row.targetDateIso)}
                    </span>
                  {/if}
                </div>
              </div>

              <!-- Barras dos itens datados -->
              {#if !isCollapsed}
                {#each row.bars as bar (bar.item.key)}
                  {@const isSelected = selectedKey === bar.item.key}
                  {@const barColor = statusColorOf(
                    bar.item.status,
                    bar.item.deadlineState === 'overdue',
                  )}
                  {@const nearRightEdge = bar.isMilestone && bar.leftPct > 74}
                  <div
                    class={cn(
                      'border-border/60 flex items-stretch border-t',
                      isSelected && 'bg-hover-veil',
                    )}
                  >
                    <button
                      type="button"
                      onclick={() =>
                        (selectedKey = selectedKey === bar.item.key ? null : bar.item.key)}
                      class="border-border hover:bg-hover-veil focus-visible:ring-ring/50 bg-background sticky left-0 z-20 flex w-64 shrink-0 cursor-pointer items-center justify-between gap-2 border-r px-4 py-2 text-left transition-colors focus-visible:ring-3 focus-visible:outline-none"
                    >
                      <span class="min-w-0 flex-1">
                        <span class="text-foreground block truncate text-xs font-medium">
                          {bar.item.title}
                        </span>
                        <span class="text-muted-foreground block truncate font-mono text-xs">
                          {bar.item.ref} · {formatShortDate(bar.endIso)}
                        </span>
                      </span>
                      {#if bar.item.person}
                        <PersonAvatar
                          name={bar.item.person.name}
                          personId={bar.item.person.id}
                          ui={{ size: 'sm' }}
                        />
                      {/if}
                    </button>

                    <div class="relative h-11 flex-1 overflow-hidden">
                      {#each gantt.ticks as tick (tick.iso)}
                        <span
                          aria-hidden="true"
                          class="border-border/50 pointer-events-none absolute top-0 bottom-0 border-l"
                          style={`left: ${tick.leftPct}%;`}
                        ></span>
                      {/each}
                      {#if gantt.todayPct !== null}
                        <span
                          aria-hidden="true"
                          class="bg-destructive/60 pointer-events-none absolute top-0 bottom-0 z-10 w-0.5"
                          style={`left: ${gantt.todayPct}%;`}
                        ></span>
                      {/if}

                      <button
                        type="button"
                        onclick={() =>
                          (selectedKey = selectedKey === bar.item.key ? null : bar.item.key)}
                        aria-label={`${bar.item.title} (${formatShortDate(bar.startIso)} a ${formatShortDate(bar.endIso)})`}
                        class={cn(
                          'rounded-chip focus-visible:ring-ring/50 absolute top-1/2 z-10 flex h-6 -translate-y-1/2 cursor-pointer items-center gap-1 overflow-hidden px-2.5 text-xs font-medium transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:outline-none',
                          bar.item.status === 'review' ? 'text-on-yellow' : 'text-on-hue',
                          bar.isMilestone && 'max-w-52',
                          nearRightEdge && '-translate-x-full',
                        )}
                        style={bar.isMilestone
                          ? `left: ${bar.leftPct}%; background-color: ${barColor};`
                          : `left: ${bar.leftPct}%; width: ${bar.widthPct}%; background-color: ${barColor};`}
                      >
                        {#if isSelected}
                          <Check class="size-3 shrink-0" aria-hidden="true" />
                        {/if}
                        <span class="truncate">{bar.item.title}</span>
                      </button>
                    </div>
                  </div>
                {/each}
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/if}

    {#if allUndated.length > 0}
      <div class="border-border border-t px-4 py-2.5">
        <button
          type="button"
          onclick={() => (showUndated = !showUndated)}
          aria-expanded={showUndated}
          class="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-control flex cursor-pointer items-center gap-1.5 text-xs font-semibold focus-visible:ring-3 focus-visible:outline-none"
        >
          {#if showUndated}
            <ChevronDown class="size-3.5" aria-hidden="true" />
          {:else}
            <ChevronRight class="size-3.5" aria-hidden="true" />
          {/if}
          Sem data definida ({allUndated.length})
        </button>

        {#if showUndated}
          <div class="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
            {#each allUndated as item (item.key)}
              <button
                type="button"
                onclick={() => (selectedKey = selectedKey === item.key ? null : item.key)}
                class="rounded-box bg-muted hover:bg-hover-veil focus-visible:ring-ring/50 flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors focus-visible:ring-3 focus-visible:outline-none"
              >
                <span class="min-w-0 flex-1">
                  <span class="text-foreground block truncate font-medium">{item.title}</span>
                  <span class="text-muted-foreground block truncate">
                    {item.projectName} · {item.kindLabel}
                  </span>
                </span>
                <StatusBadge
                  data={{ label: item.statusLabel }}
                  ui={{ tone: item.statusTone, size: 'sm' }}
                />
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>

  {#if selectedItem}
    <Inspector
      data={{ item: selectedItem, allItems }}
      ui={{ isCentral: ui?.isCentral }}
      state={{
        canEdit: ganttState?.canEdit,
        isUpdatingStatus: ganttState?.isUpdatingStatus,
        isUpdatingDeadline: ganttState?.isUpdatingDeadline,
      }}
      actions={{
        onClose: () => (selectedKey = null),
        onSelectItem: (key) => (selectedKey = key),
        onEditDeliverable: actions?.onEditDeliverable,
        onDeliverableStatusChange: actions?.onDeliverableStatusChange,
        onTaskDueDateChange: actions?.onTaskDueDateChange,
      }}
    />
  {/if}
</div>
