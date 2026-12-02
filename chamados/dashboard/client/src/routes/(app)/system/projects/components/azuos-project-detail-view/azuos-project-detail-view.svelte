<!--
  @component
  A PÁGINA DE UM SISTEMA: em que etapa ele está, previsão de entrega, foco atual, entregas/marcos
  com prazos e tudo o que aconteceu nele.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import {
    projectDeadlineStateOf,
    projectDeliverableStatusLabel,
    projectDeliverableStatusTone,
    softwareProjectStatusLabel,
    TIMELINE_EVENT_TYPE_LABELS,
    type ProjectDeliverableStatus,
  } from '@template/shared/domain/software-project.util';
  import { ticketProblemTypeLabel } from '@template/shared/domain/ticket-catalog.util';
  import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
  import { ticketStatusLabel, ticketStatusTone } from '@template/shared/domain/ticket-status.util';
  import {
    type SoftwareProject,
    type SoftwareProjectDeliverable,
  } from '@template/shared/schemas/software-project.schema';
  import { type SoftwareTimelineEvent } from '@template/shared/schemas/software-timeline.schema';
  import { type Ticket } from '@template/shared/schemas/ticket.schema';

  import BackButton from '$lib/components/azuos-back-button/azuos-back-button.svelte';
  import { type StatusBadgeTone } from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import {
    type ProjectProgress,
    type ProjectTimelineDay,
    type ProjectTimelineFilter,
  } from '$lib/hooks/use-software-project-detail/use-software-project-detail.svelte';

  export type AzuosProjectDetailViewProps = {
    data: {
      /** O nome da tela para onde o "voltar" leva — a anterior do caminho da pessoa. */
      backDestination?: string;
      project: SoftwareProject;
      deliverables?: SoftwareProjectDeliverable[];
      progress: ProjectProgress;
      days: ProjectTimelineDay[];
      openTickets: Ticket[];
      filter: ProjectTimelineFilter;
      isTruncated?: boolean;
      syncMessage?: string | null;
    };
    state: {
      isSyncing?: boolean;
      syncError?: string | null;
      canSync?: boolean;
      canEdit?: boolean;
    };
    actions: {
      onFilterChange: (filter: ProjectTimelineFilter) => void;
      onSync: () => void;
      onBack: () => void;
      onOpenTicket: (ticket: Ticket) => void;
      onEditProject?: () => void;
      onAddDeliverable?: () => void;
      onEditDeliverable?: (deliverable: SoftwareProjectDeliverable) => void;
      onDeliverableStatusChange?: (
        deliverable: SoftwareProjectDeliverable,
        status: ProjectDeliverableStatus,
      ) => void;
    };
  };

  const FILTER_OPTIONS = [
    { value: 'pr', label: 'Pull Requests' },
    { value: 'merge', label: 'Merges' },
    { value: 'issue', label: 'Issues' },
  ];

  /** O que o evento significa para quem não lê GitHub: "entregue", "em andamento", "resolvida". */
  export function eventStatusOf(event: SoftwareTimelineEvent): {
    label: string;
    tone: StatusBadgeTone;
  } {
    if (event.type === 'merge') return { label: 'Entregue', tone: 'success' };
    if (event.type === 'pr' && event.status === 'merged')
      return { label: 'Entregue', tone: 'success' };
    if (event.type === 'pr' && event.status === 'open')
      return { label: 'Em andamento', tone: 'info' };
    if (event.type === 'issue' && event.status === 'open')
      return { label: 'Pendente', tone: 'warning' };
    if (event.type === 'issue') return { label: 'Resolvida', tone: 'success' };
    if (event.type === 'pr') return { label: 'Fechado sem merge', tone: 'neutral' };

    return { label: TIMELINE_EVENT_TYPE_LABELS[event.type], tone: 'brand' };
  }

  /** "Ana Exemplo com Bruno Teste": quem fez, e quem fez junto. */
  export function peopleLineOf(event: SoftwareTimelineEvent): string {
    const author = event.authorName || event.author || 'Não informado';
    const others = (event.coAuthors ?? []).filter((name) => name.trim() !== '');
    if (others.length === 0) return author;

    return `${author} com ${others.join(', ')}`;
  }

  function formatDay(day: string): string {
    return new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  function formatTime(iso: string): string {
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }
</script>

<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import CheckCircle2 from '@lucide/svelte/icons/check-circle-2';
  import Circle from '@lucide/svelte/icons/circle';
  import CircleDot from '@lucide/svelte/icons/circle-dot';
  import Flag from '@lucide/svelte/icons/flag';
  import GitMerge from '@lucide/svelte/icons/git-merge';
  import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
  import History from '@lucide/svelte/icons/history';
  import LifeBuoy from '@lucide/svelte/icons/life-buoy';
  import PackageCheck from '@lucide/svelte/icons/package-check';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Sparkles from '@lucide/svelte/icons/sparkles';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import OptionPicker from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
  import PageHeader from '$lib/components/azuos-page-header/azuos-page-header.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import ProgressBar from '$lib/components/azuos-progress-bar/azuos-progress-bar.svelte';
  import StatCardGrid from '$lib/components/azuos-stat-card-grid/azuos-stat-card-grid.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import TimelineStep from '$lib/components/azuos-timeline-step/azuos-timeline-step.svelte';
  import Timeline from '$lib/components/azuos-timeline/azuos-timeline.svelte';
  import {
    deadlineToneOf,
    formatDeadlineLabel,
    localTodayIso,
  } from '$lib/utils/project-map.util';
  import { projectStatusTone } from '../azuos-project-table/azuos-project-table.svelte';

  let { data, state, actions }: AzuosProjectDetailViewProps = $props();

  const todayIso = localTodayIso();
  const deliverables = $derived(data.deliverables ?? []);
  const deliverablesDone = $derived(
    deliverables.filter((item) => item.status === 'done').length,
  );
  const deliverablesPercentage = $derived(
    deliverables.length > 0 ? Math.round((deliverablesDone / deliverables.length) * 100) : 0,
  );
  const projectDeadlineState = $derived(
    projectDeadlineStateOf(
      data.project.targetDate,
      deliverables.length > 0 && deliverablesDone === deliverables.length,
      todayIso,
    ),
  );
  const projectDeadlineLabel = $derived(
    formatDeadlineLabel(data.project.targetDate, projectDeadlineState, todayIso),
  );

  const progress = $derived(data.progress);
  const inProgress = $derived([...progress.openPullRequests, ...progress.openIssues]);
  const ICONS = { pr: GitPullRequest, merge: GitMerge, issue: CircleDot } as const;
  const iconOf = (event: SoftwareTimelineEvent) =>
    ICONS[event.type as keyof typeof ICONS] ?? History;
</script>

<div class="flex w-full flex-col gap-6">
  <BackButton
    data={{ destination: data.backDestination ?? 'os projetos' }}
    actions={{ onClick: actions.onBack }}
  />

  <PageHeader
    data={{
      title: data.project.name,
      description: data.project.description || 'Sem descrição cadastrada.',
    }}
  >
    <StatusBadge
      data={{ label: softwareProjectStatusLabel(data.project.status) }}
      ui={{ tone: projectStatusTone(data.project) }}
    />
    {#if projectDeadlineLabel}
      <StatusBadge
        data={{ label: `Previsão: ${projectDeadlineLabel}` }}
        ui={{ tone: deadlineToneOf(projectDeadlineState) }}
      />
    {/if}
    {#if state.canEdit && actions.onEditProject}
      <ActionButton
        data={{ label: 'Editar sistema' }}
        ui={{ variant: 'secondary', icon: Pencil }}
        actions={{ onClick: actions.onEditProject }}
      />
    {/if}
    {#if state.canSync}
      <ActionButton
        data={{ label: 'Sincronizar com o GitHub', loadingLabel: 'Sincronizando…' }}
        ui={{ variant: 'secondary', icon: RefreshCw }}
        state={{ isLoading: state.isSyncing }}
        actions={{ onClick: actions.onSync }}
      />
    {/if}
  </PageHeader>

  {#if data.project.currentFocus}
    <ContentCard
      data={{ label: 'Foco atual do projeto', title: '' }}
      ui={{ className: 'min-w-0' }}
    >
      {#snippet body()}
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-start gap-2.5">
            <Sparkles class="text-primary mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-muted-foreground text-xs font-medium">Foco atual</p>
              <p class="text-foreground text-sm font-medium">{data.project.currentFocus}</p>
            </div>
          </div>
          {#if data.project.responsibleName}
            <span class="flex items-center gap-2 text-xs text-muted-foreground">
              <PersonAvatar
                name={data.project.responsibleName}
                personId={data.project.responsibleId}
                ui={{ size: 'sm' }}
              />
              <span>{data.project.responsibleName}</span>
            </span>
          {/if}
        </div>
      {/snippet}
    </ContentCard>
  {/if}

  {#if state.syncError}
    <ErrorState data={{ message: state.syncError }} ui={{ variant: 'inline' }} />
  {:else if data.syncMessage}
    <p class="text-muted-foreground text-sm" role="status">{data.syncMessage}</p>
  {/if}

  <!-- 1. O andamento de relance. -->
  <StatCardGrid>
    <ContentCard
      data={{
        label: 'Em andamento',
        title: 'Em andamento',
        highlight: { value: progress.openPullRequests.length, hint: 'PRs abertos' },
      }}
      ui={{ icon: GitPullRequest, iconTone: 'info' }}
    />
    <ContentCard
      data={{
        label: 'Issues pendentes',
        title: 'Issues pendentes',
        highlight: { value: progress.openIssues.length },
      }}
      ui={{ icon: CircleDot, iconTone: 'warning' }}
    />
    <ContentCard
      data={{
        label: 'Entregas em 7 dias',
        title: 'Entregas em 7 dias',
        highlight: { value: progress.deliveredLastWeek, hint: 'PRs mergeados e merges sem PR' },
      }}
      ui={{ icon: PackageCheck, iconTone: 'success' }}
    />
    <ContentCard
      data={{
        label: 'Chamados abertos',
        title: 'Chamados abertos',
        highlight: { value: data.openTickets.length },
      }}
      ui={{ icon: LifeBuoy, iconTone: 'danger' }}
    />
  </StatCardGrid>

  <!-- 2. Entregas e prazos planejados do projeto (alimentam diretamente o Mapa do Gestor). -->
  <ContentCard
    data={{
      label: 'Entregas e prazos',
      title: 'Entregas e prazos',
      meta: 'Marcos acompanhados no Mapa de Projetos em Clusters e Timeline.',
    }}
    ui={{ className: 'min-w-0', icon: Flag, iconTone: 'brand' }}
  >
    {#snippet tools()}
      {#if state.canEdit && actions.onAddDeliverable}
        <ActionButton
          data={{ label: 'Nova entrega' }}
          ui={{ variant: 'secondary', size: 'sm', icon: Plus }}
          actions={{ onClick: actions.onAddDeliverable }}
        />
      {/if}
    {/snippet}
    {#snippet body()}
      <div class="flex flex-col gap-3">
        {#if deliverables.length > 0}
          <ProgressBar
            data={{
              percentage: deliverablesPercentage,
              done: deliverablesDone,
              total: deliverables.length,
            }}
            ui={{ showCount: true, itemLabel: 'entregas' }}
          />
          <ul class="divide-border divide-y">
            {#each deliverables as item (item.id)}
              {@const itemDeadlineState = projectDeadlineStateOf(
                item.dueDate,
                item.status === 'done',
                todayIso,
              )}
              {@const itemDeadlineLabel = formatDeadlineLabel(
                item.dueDate,
                itemDeadlineState,
                todayIso,
              )}
              <li class="flex flex-wrap items-center gap-3 py-2.5">
                {#if state.canEdit && actions.onDeliverableStatusChange}
                  <button
                    type="button"
                    aria-label={item.status === 'done'
                      ? `Reabrir entrega ${item.title}`
                      : `Concluir entrega ${item.title}`}
                    onclick={() =>
                      actions.onDeliverableStatusChange?.(
                        item,
                        item.status === 'done' ? 'in_progress' : 'done',
                      )}
                    class="control-icon-sm rounded-control text-muted-foreground hover:bg-hover-veil hover:text-foreground focus-visible:ring-ring/50 inline-flex shrink-0 items-center justify-center transition-colors focus-visible:ring-3 focus-visible:outline-none"
                  >
                    {#if item.status === 'done'}
                      <CheckCircle2 class="text-hue-green size-4" aria-hidden="true" />
                    {:else}
                      <Circle class="size-4" aria-hidden="true" />
                    {/if}
                  </button>
                {/if}

                <div class="min-w-0 flex-1">
                  <p class="text-foreground text-sm font-medium break-words">{item.title}</p>
                  {#if item.description}
                    <p class="text-muted-foreground truncate text-xs">{item.description}</p>
                  {/if}
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  {#if itemDeadlineLabel}
                    <StatusBadge
                      data={{ label: itemDeadlineLabel }}
                      ui={{ tone: deadlineToneOf(itemDeadlineState), size: 'sm' }}
                    />
                  {/if}

                  {#if item.ownerName}
                    <span class="flex items-center gap-1.5" title={item.ownerName}>
                      <PersonAvatar
                        name={item.ownerName}
                        personId={item.ownerId}
                        ui={{ size: 'sm' }}
                      />
                      <span class="text-muted-foreground hidden max-w-28 truncate text-xs sm:inline">
                        {item.ownerName}
                      </span>
                    </span>
                  {/if}

                  <StatusBadge
                    data={{ label: projectDeliverableStatusLabel(item.status) }}
                    ui={{ tone: projectDeliverableStatusTone(item.status), size: 'sm' }}
                  />

                  {#if state.canEdit && actions.onEditDeliverable}
                    <ActionButton
                      data={{ label: `Editar ${item.title}` }}
                      ui={{ variant: 'ghost', size: 'sm', icon: Pencil, isIconOnly: true }}
                      actions={{ onClick: () => actions.onEditDeliverable?.(item) }}
                    />
                  {/if}
                </div>
              </li>
            {/each}
          </ul>
        {:else}
          <div class="flex flex-col items-center gap-2 py-4 text-center">
            <CalendarClock class="text-muted-foreground size-5" aria-hidden="true" />
            <p class="text-muted-foreground text-sm">
              Nenhuma entrega cadastrada ainda para este sistema.
            </p>
          </div>
        {/if}
      </div>
    {/snippet}
  </ContentCard>

  <!-- 3. O que está acontecendo agora, e os chamados que dependem disso. -->
  <div class="grid min-w-0 gap-5 lg:grid-cols-2">
    <ContentCard
      data={{
        label: 'Em andamento agora',
        title: 'Em andamento agora',
        meta: 'PRs abertos e issues pendentes, do mais recente.',
      }}
      ui={{ className: 'min-w-0', icon: GitPullRequest, iconTone: 'info' }}
    >
      {#snippet body()}
        {#if inProgress.length === 0}
          <p class="text-muted-foreground py-4 text-center text-sm">Nada em aberto neste sistema.</p>
        {:else}
          <ul class="divide-border -mx-4 divide-y">
            {#each inProgress as event (event.id)}
              {@const Icon = iconOf(event)}
              {@const status = eventStatusOf(event)}
              <li class="flex min-w-0 items-start gap-3 px-4 py-3">
                <Icon class="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div class="min-w-0 flex-1">
                  <p class="text-foreground text-sm font-medium break-words">{event.title}</p>
                  <p class="text-muted-foreground text-xs">
                    {event.externalId ?? ''} · {peopleLineOf(event)} · desde {formatDate(event.eventDate)}
                  </p>
                </div>
                <StatusBadge data={{ label: status.label }} ui={{ tone: status.tone, size: 'sm' }} />
                {#if event.url}
                  <a
                    href={event.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-muted-foreground hover:text-foreground shrink-0"
                    aria-label={`Abrir ${event.externalId ?? 'item'} no GitHub`}
                  >
                    <ArrowUpRight class="size-4" aria-hidden="true" />
                  </a>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      {/snippet}
    </ContentCard>

    <ContentCard
      data={{
        label: 'Chamados abertos',
        title: 'Chamados abertos',
        meta: 'Os pedidos de suporte deste sistema ainda sem solução.',
      }}
      ui={{ className: 'min-w-0', icon: LifeBuoy, iconTone: 'danger' }}
    >
      {#snippet body()}
        {#if data.openTickets.length === 0}
          <p class="text-muted-foreground py-4 text-center text-sm">Nenhum chamado aberto.</p>
        {:else}
          <ul class="flex flex-col gap-0.5">
            {#each data.openTickets as ticket (ticket.id)}
              <li>
                <button
                  type="button"
                  onclick={() => actions.onOpenTicket(ticket)}
                  class="hover:bg-hover-veil rounded-control focus-visible:ring-ring/50 flex w-full min-w-0 items-start gap-3 px-2 py-2 text-left transition-colors focus-visible:ring-3 focus-visible:outline-none"
                >
                  <div class="min-w-0 flex-1">
                    <p class="text-foreground text-sm font-medium">
                      <span class="font-mono text-xs">{formatTicketProtocol(ticket.id)}</span> ·
                      {ticketProblemTypeLabel(ticket.problemType)}
                    </p>
                    <p class="text-muted-foreground truncate text-xs">{ticket.requesterName}</p>
                  </div>
                  <StatusBadge
                    data={{ label: ticketStatusLabel(ticket.status) }}
                    ui={{ tone: ticketStatusTone(ticket.status), size: 'sm' }}
                  />
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      {/snippet}
    </ContentCard>
  </div>

  <!-- 4. A timeline, dia a dia. -->
  <ContentCard
    data={{
      label: 'Timeline',
      title: 'Timeline',
      meta: 'Tudo o que aconteceu no repositório, com quem fez e quem fez junto.',
    }}
    ui={{ className: 'min-w-0', icon: History, iconTone: 'steel' }}
  >
    {#snippet tools()}
      <OptionPicker
        data={{ value: data.filter, options: FILTER_OPTIONS }}
        ui={{ ariaLabel: 'Filtrar a timeline', allLabel: 'Tudo' }}
        actions={{
          onChange: (value: string) => actions.onFilterChange(value as ProjectTimelineFilter),
        }}
      />
    {/snippet}
    {#snippet body()}
      {#if data.days.length === 0}
        <EmptyState
          data={{
            title: 'Nada na timeline ainda',
            description:
              'Sincronize com o GitHub para trazer os PRs, merges e issues deste sistema.',
          }}
          ui={{ icon: History }}
        />
      {:else}
        <ol class="flex flex-col gap-6 pt-2">
          {#each data.days as day (day.day)}
            <li class="min-w-0">
              <h3 class="text-muted-foreground mb-3 text-sm font-medium">{formatDay(day.day)}</h3>
              <Timeline>
                {#each day.events as event, index (event.id)}
                  {@const status = eventStatusOf(event)}
                  <TimelineStep
                    data={{
                      title: event.title,
                      description: `${TIMELINE_EVENT_TYPE_LABELS[event.type]}${event.externalId ? ` ${event.externalId}` : ''} · ${peopleLineOf(event)} · ${formatTime(event.eventDate)}`,
                      icon: iconOf(event),
                    }}
                    ui={{ isLast: index === day.events.length - 1 }}
                  >
                    <span class="flex flex-wrap items-center gap-2 text-xs">
                      <StatusBadge
                        data={{ label: status.label }}
                        ui={{ tone: status.tone, size: 'sm' }}
                      />
                      {#if event.url}
                        <a
                          href={event.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="text-primary hover:underline"
                        >
                          ver no GitHub
                        </a>
                      {/if}
                    </span>
                  </TimelineStep>
                {/each}
              </Timeline>
            </li>
          {/each}
        </ol>
        {#if data.isTruncated}
          <p class="text-muted-foreground border-border mt-4 border-t pt-3 text-xs">
            Mostrando a atividade mais recente. O histórico mais antigo continua no GitHub.
          </p>
        {/if}
      {/if}
    {/snippet}
  </ContentCard>
</div>
