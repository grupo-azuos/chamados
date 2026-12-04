<!--
  @component
  PAINEL LATERAL DE DETALHES (INSPETOR) — abre ao clicar em qualquer cartão ou barra das visões
  Timeline Fluxo, Árvore Progressiva, Constelação e Roadmap Gantt. Permite isolar a cadeia
  conectada no mapa, trocar o status de entregas em 1 clique, abrir o registro completo e navegar
  pelos itens relacionados. Fecha com Esc ou pelo botão X.
-->
<script lang="ts" module>
  import { type ProjectDeliverableStatus } from '@template/shared/domain/software-project.util';
  import { type ProjectMapDeliverable } from '@template/shared/schemas/project-map.schema';

  import { type ProjectMapWorkItem } from '$lib/utils/project-map.util';

  export type AzuosProjectMapInspectorProps = {
    data: {
      item: ProjectMapWorkItem;
      allItems: readonly ProjectMapWorkItem[];
    };
    ui?: { isCentral?: boolean };
    state?: {
      canEdit?: boolean;
      isIsolated?: boolean;
      isUpdatingStatus?: boolean;
      isUpdatingDeadline?: boolean;
    };
    actions: {
      onClose: () => void;
      onSelectItem: (key: string) => void;
      onToggleIsolate?: () => void;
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
  import AlertOctagon from '@lucide/svelte/icons/alert-octagon';
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import CheckCircle2 from '@lucide/svelte/icons/check-circle-2';
  import CheckSquare from '@lucide/svelte/icons/check-square';
  import Circle from '@lucide/svelte/icons/circle';
  import CircleDot from '@lucide/svelte/icons/circle-dot';
  import Clock from '@lucide/svelte/icons/clock';
  import Crosshair from '@lucide/svelte/icons/crosshair';
  import Flag from '@lucide/svelte/icons/flag';
  import GitMerge from '@lucide/svelte/icons/git-merge';
  import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
  import LifeBuoy from '@lucide/svelte/icons/life-buoy';
  import Pencil from '@lucide/svelte/icons/pencil';
  import X from '@lucide/svelte/icons/x';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import DeadlinePicker from '$lib/components/azuos-deadline-picker/azuos-deadline-picker.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import { formatShortDate, type ProjectMapWorkStatus } from '$lib/utils/project-map.util';

  let { data, ui, state: inspectorState, actions }: AzuosProjectMapInspectorProps = $props();

  const item = $derived(data.item);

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

  const STATUS_BUTTONS: {
    deliverableStatus: ProjectDeliverableStatus;
    workStatus: ProjectMapWorkStatus;
    label: string;
    icon: typeof CheckCircle2;
  }[] = [
    { deliverableStatus: 'done', workStatus: 'done', label: 'Concluído', icon: CheckCircle2 },
    {
      deliverableStatus: 'in_progress',
      workStatus: 'active',
      label: 'Em andamento',
      icon: Clock,
    },
    {
      deliverableStatus: 'review',
      workStatus: 'review',
      label: 'Em revisão',
      icon: GitPullRequest,
    },
    {
      deliverableStatus: 'blocked',
      workStatus: 'blocked',
      label: 'Bloqueado',
      icon: AlertOctagon,
    },
    { deliverableStatus: 'planned', workStatus: 'planned', label: 'Planejado', icon: Circle },
  ];

  const Icon = $derived(KIND_ICONS[item.kind]);
  const canTransitionStatus = $derived(
    Boolean(
      item.deliverable &&
        inspectorState?.canEdit &&
        actions.onDeliverableStatusChange &&
        !inspectorState?.isUpdatingStatus,
    ),
  );
  const canEditDeliverable = $derived(
    Boolean(item.deliverable && inspectorState?.canEdit && actions.onEditDeliverable),
  );
  const canEditTaskDeadline = $derived(
    Boolean(
      item.kind === 'task' &&
        item.taskId !== null &&
        inspectorState?.canEdit &&
        actions.onTaskDueDateChange,
    ),
  );

  const relatedItems = $derived.by(() => {
    const byKey = new Map(data.allItems.map((entry) => [entry.key, entry]));

    return item.relatedKeys
      .map((key) => byKey.get(key))
      .filter((entry): entry is ProjectMapWorkItem => Boolean(entry));
  });

  const dateHint = $derived.by(() => {
    if (item.dueDate) return formatShortDate(item.dueDate);
    if (item.eventDate && item.eventDate.length >= 10) {
      return formatShortDate(item.eventDate.slice(0, 10));
    }

    return null;
  });

  const descriptionText = $derived(item.deliverable?.description ?? item.subtitle);

  function isCurrentStatus(
    deliverableStatus: ProjectDeliverableStatus,
    workStatus: ProjectMapWorkStatus,
  ): boolean {
    if (item.deliverable) return item.deliverable.status === deliverableStatus;

    return item.status === workStatus;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') actions.onClose();
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<aside
  aria-label={`Detalhes de ${item.title}`}
  class="rounded-surface bg-card shadow-card flex h-full w-full shrink-0 flex-col overflow-hidden lg:w-96"
>
  <div class="border-border flex items-center justify-between gap-2 border-b px-4 py-3">
    <div class="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
      <Icon class="size-3.5 shrink-0" aria-hidden="true" />
      <span class="truncate font-mono">{item.ref}</span>
      <span aria-hidden="true">·</span>
      <span class="truncate">{item.kindLabel}</span>
      {#if dateHint}
        <span aria-hidden="true">·</span>
        <span class="shrink-0 tabular-nums">{dateHint}</span>
      {/if}
    </div>
    <ActionButton
      data={{ label: 'Fechar detalhes' }}
      ui={{ variant: 'ghost', size: 'sm', icon: X, isIconOnly: true }}
      actions={{ onClick: actions.onClose }}
    />
  </div>

  <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
    <div class="flex flex-col gap-2">
      <h3 class="text-foreground text-base leading-snug font-semibold break-words">
        {item.title}
      </h3>
      {#if descriptionText}
        <p class="text-muted-foreground text-xs leading-relaxed break-words">
          {descriptionText}
        </p>
      {/if}
    </div>

    {#if actions.onToggleIsolate}
      <button
        type="button"
        onclick={actions.onToggleIsolate}
        aria-pressed={Boolean(inspectorState?.isIsolated)}
        class={cn(
          'control-md rounded-button focus-visible:ring-ring/50 inline-flex w-full cursor-pointer items-center justify-center gap-2 px-3 text-xs font-semibold transition-colors focus-visible:ring-3 focus-visible:outline-none',
          inspectorState?.isIsolated
            ? 'bg-foreground text-background'
            : 'bg-muted text-foreground hover:bg-hover-veil',
        )}
      >
        <Crosshair class="size-3.5" aria-hidden="true" />
        {inspectorState?.isIsolated ? 'Mostrar mapa inteiro' : 'Isolar cadeia no mapa'}
      </button>
    {/if}

    <section aria-label="Status no fluxo" class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <span class="text-muted-foreground text-xs font-semibold">Status no fluxo</span>
        {#if item.deliverable && inspectorState?.canEdit}
          <span class="text-muted-foreground text-xs">Clique para mudar</span>
        {:else if !item.deliverable}
          <span class="text-muted-foreground text-xs">Sincronizado</span>
        {/if}
      </div>

      <div class="grid grid-cols-2 gap-1.5">
        {#each STATUS_BUTTONS as option (option.deliverableStatus)}
          {@const StatusIcon = option.icon}
          {@const active = isCurrentStatus(option.deliverableStatus, option.workStatus)}
          <button
            type="button"
            disabled={!canTransitionStatus}
            aria-pressed={active}
            onclick={() => {
              if (!item.deliverable || active) return;
              actions.onDeliverableStatusChange?.(
                item.projectId,
                item.deliverable.id,
                option.deliverableStatus,
              );
            }}
            class={cn(
              'rounded-control focus-visible:ring-ring/50 flex items-center gap-2 px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:outline-none',
              active
                ? 'bg-foreground text-background'
                : 'bg-muted text-foreground',
              canTransitionStatus && !active && 'hover:bg-hover-veil cursor-pointer',
              !canTransitionStatus && !active && 'opacity-55',
            )}
          >
            <StatusIcon class="size-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{option.label}</span>
          </button>
        {/each}
      </div>
    </section>

    <dl class="border-border divide-border divide-y border-t text-xs">
      <div class="flex items-center justify-between gap-3 py-2.5">
        <dt class="text-muted-foreground shrink-0">Projeto</dt>
        <dd class="min-w-0 text-right font-medium text-foreground">
          {#if !ui?.isCentral}
            <a
              href={`/system/projects/${item.projectId}`}
              class="hover:text-primary inline-flex items-center gap-1.5 truncate"
            >
              <span
                aria-hidden="true"
                class={cn('size-2 shrink-0 rounded-full', cardToneClasses(item.projectColor).swatch)}
                style={cardToneClasses(item.projectColor).style || undefined}
              ></span>
              <span class="truncate">{item.projectName}</span>
            </a>
          {:else}
            <span class="inline-flex items-center gap-1.5 truncate">
              <span
                aria-hidden="true"
                class={cn('size-2 shrink-0 rounded-full', cardToneClasses(item.projectColor).swatch)}
                style={cardToneClasses(item.projectColor).style || undefined}
              ></span>
              <span class="truncate">{item.projectName}</span>
            </span>
          {/if}
        </dd>
      </div>

      <div class="flex items-center justify-between gap-3 py-2.5">
        <dt class="text-muted-foreground shrink-0">Prazo</dt>
        <dd class="flex items-center justify-end gap-1.5">
          {#if canEditTaskDeadline && item.taskId !== null}
            <DeadlinePicker
              data={{
                value: item.dueDate,
                min: item.startDate,
                label: item.deadlineLabel,
                emptyLabel: 'Definir prazo',
                ariaLabel: `Definir prazo da tarefa ${item.title}`,
              }}
              ui={{ tone: item.deadlineTone, size: 'sm' }}
              state={{ isSaving: inspectorState?.isUpdatingDeadline }}
              actions={{
                onChange: (value) => actions.onTaskDueDateChange?.(item.taskId!, value),
              }}
            />
          {:else if item.deadlineLabel}
            <StatusBadge
              data={{ label: item.deadlineLabel }}
              ui={{ tone: item.deadlineTone, size: 'sm' }}
            />
          {:else}
            <span class="text-muted-foreground">Sem prazo definido</span>
          {/if}
        </dd>
      </div>

      <div class="flex items-center justify-between gap-3 py-2.5">
        <dt class="text-muted-foreground shrink-0">Responsável</dt>
        <dd class="flex min-w-0 items-center justify-end gap-1.5">
          {#if item.person}
            <PersonAvatar name={item.person.name} personId={item.person.id} ui={{ size: 'sm' }} />
            <span class="text-foreground truncate font-medium">{item.person.name}</span>
          {:else}
            <span class="text-muted-foreground">Não definido</span>
          {/if}
        </dd>
      </div>

      <div class="flex items-center justify-between gap-3 py-2.5">
        <dt class="text-muted-foreground shrink-0">Situação</dt>
        <dd>
          <StatusBadge
            data={{ label: item.statusLabel }}
            ui={{ tone: item.statusTone, size: 'sm' }}
          />
        </dd>
      </div>
    </dl>

    {#if canEditDeliverable || item.href}
      <div class="flex flex-wrap gap-2">
        {#if canEditDeliverable && item.deliverable}
          <ActionButton
            data={{ label: 'Editar entrega' }}
            ui={{ variant: 'secondary', size: 'sm', icon: Pencil, className: 'flex-1' }}
            actions={{
              onClick: () => actions.onEditDeliverable?.(item.projectId, item.deliverable!),
            }}
          />
        {/if}
        {#if item.href}
          <a
            href={item.href}
            target={item.isExternal ? '_blank' : undefined}
            rel={item.isExternal ? 'noopener noreferrer' : undefined}
            class="control-sm rounded-button bg-muted text-foreground hover:bg-hover-veil focus-visible:ring-ring/50 inline-flex flex-1 items-center justify-center gap-1.5 px-3 text-xs font-semibold transition-colors focus-visible:ring-3 focus-visible:outline-none"
          >
            {item.isExternal ? 'Abrir no GitHub' : `Abrir ${item.kindLabel.toLowerCase()}`}
            <ArrowUpRight class="size-3.5" aria-hidden="true" />
          </a>
        {/if}
      </div>
    {/if}

    {#if relatedItems.length > 0}
      <section aria-label="Itens relacionados" class="border-border flex flex-col gap-2 border-t pt-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-foreground text-xs font-semibold">
            Relacionados ({relatedItems.length})
          </span>
          <span class="text-muted-foreground text-xs">Vínculos diretos</span>
        </div>
        <div class="flex flex-col gap-1.5">
          {#each relatedItems as rel (rel.key)}
            <button
              type="button"
              onclick={() => actions.onSelectItem(rel.key)}
              class="rounded-box bg-muted hover:bg-hover-veil focus-visible:ring-ring/50 flex w-full cursor-pointer flex-col gap-1 px-3 py-2 text-left transition-colors focus-visible:ring-3 focus-visible:outline-none"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-muted-foreground truncate font-mono text-xs">
                  {rel.ref} · {rel.kindLabel}
                </span>
                <StatusBadge
                  data={{ label: rel.statusLabel }}
                  ui={{ tone: rel.statusTone, size: 'sm' }}
                />
              </div>
              <span class="text-foreground line-clamp-2 text-xs font-medium">{rel.title}</span>
            </button>
          {/each}
        </div>
      </section>
    {/if}
  </div>

  <div class="border-border border-t px-4 py-2.5 text-center">
    <span class="text-muted-foreground text-xs">Pressione Esc para fechar os detalhes</span>
  </div>
</aside>
