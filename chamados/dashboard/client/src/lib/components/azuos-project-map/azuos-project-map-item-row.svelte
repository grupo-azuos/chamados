<!--
  @component
  UM ITEM DO MAPA (entrega, tarefa, chamado, PR, issue ou cronograma), em linha (Clusters) ou em
  cartão compacto (Timeline Fluxo). Ao passar o mouse ou focar, avisa o pai para destacar os itens
  ligados diretamente (chamado ↔ tarefa ↔ issue ↔ PR).
-->
<script lang="ts" module>
  import { type ProjectMapDeliverable } from '@template/shared/schemas/project-map.schema';

  import { type ProjectMapWorkItem } from '$lib/utils/project-map.util';

  export type AzuosProjectMapItemRowProps = {
    data: {
      item: ProjectMapWorkItem;
      /** Quando agrupado por prazo, mostra de qual projeto o item é. */
      showProject?: boolean;
    };
    ui?: {
      variant?: 'row' | 'card';
    };
    state?: {
      isHighlighted?: boolean;
      isRelated?: boolean;
      canEditDeliverable?: boolean;
      canEditTaskDeadline?: boolean;
      isUpdatingDeadline?: boolean;
    };
    actions?: {
      onHover?: (key: string | null) => void;
      onEditDeliverable?: (projectId: number, deliverable: ProjectMapDeliverable) => void;
      onTaskDueDateChange?: (taskId: number, dueDate: string | null) => void;
    };
  };
</script>

<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import CheckSquare from '@lucide/svelte/icons/check-square';
  import CircleDot from '@lucide/svelte/icons/circle-dot';
  import Flag from '@lucide/svelte/icons/flag';
  import GitMerge from '@lucide/svelte/icons/git-merge';
  import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
  import LifeBuoy from '@lucide/svelte/icons/life-buoy';
  import Pencil from '@lucide/svelte/icons/pencil';

  import DeadlinePicker from '$lib/components/azuos-deadline-picker/azuos-deadline-picker.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: rowState, actions }: AzuosProjectMapItemRowProps = $props();

  const item = $derived(data.item);
  const variant = $derived(ui?.variant ?? 'row');
  const isEditableDeliverable = $derived(
    Boolean(item.deliverable && rowState?.canEditDeliverable && actions?.onEditDeliverable),
  );
  const isEditableTaskDeadline = $derived(
    Boolean(
      item.kind === 'task' &&
        item.taskId !== null &&
        rowState?.canEditTaskDeadline &&
        actions?.onTaskDueDateChange,
    ),
  );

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

  const Icon = $derived(KIND_ICONS[item.kind]);

  const containerClass = $derived(
    cn(
      'w-full min-w-0 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
      variant === 'card'
        ? 'rounded-box bg-muted flex flex-col gap-2 p-3'
        : 'rounded-control flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-2.5 py-2.5',
      rowState?.isHighlighted && (variant === 'card' ? 'bg-hover-veil' : 'bg-muted'),
      !rowState?.isHighlighted && rowState?.isRelated && 'bg-hover-veil',
      (isEditableDeliverable || item.href) && 'hover:bg-hover-veil cursor-pointer',
    ),
  );
</script>

{#snippet mainInfo(showStaticDeadline: boolean)}
  <div class={cn('min-w-0', variant === 'row' ? 'flex-1' : 'flex flex-col gap-1.5')}>
    <div class="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
      <Icon class="size-3.5 shrink-0" aria-hidden="true" />
      <span class="font-mono">{item.ref}</span>
      <span aria-hidden="true">·</span>
      <span>{item.kindLabel}</span>
      {#if data.showProject}
        <span aria-hidden="true">·</span>
        <span class="inline-flex items-center gap-1 font-medium text-foreground">
          <span
            class={cn('size-2 rounded-full', cardToneClasses(item.projectColor).swatch)}
            style={cardToneClasses(item.projectColor).style || undefined}
            aria-hidden="true"
          ></span>
          {item.projectName}
        </span>
      {/if}
      {#if showStaticDeadline && item.deadlineLabel}
        <StatusBadge
          data={{ label: item.deadlineLabel }}
          ui={{ tone: item.deadlineTone, size: 'sm' }}
        />
      {/if}
    </div>

    <p class="text-foreground mt-0.5 text-sm font-medium break-words">
      {item.title}
    </p>

    {#if item.subtitle}
      <p class="text-muted-foreground truncate text-xs">{item.subtitle}</p>
    {/if}
  </div>
{/snippet}

{#snippet rightMeta()}
  <div
    class={cn(
      'flex shrink-0 items-center gap-2',
      variant === 'card' ? 'justify-between pt-0.5' : 'ml-auto',
    )}
  >
    {#if isEditableTaskDeadline && item.taskId !== null}
      <DeadlinePicker
        data={{
          value: item.dueDate,
          min: item.startDate,
          label: item.deadlineLabel,
          emptyLabel: 'Prazo',
          ariaLabel: `Definir prazo da tarefa ${item.title}`,
        }}
        ui={{ tone: item.deadlineTone, size: 'sm' }}
        state={{ isSaving: rowState?.isUpdatingDeadline }}
        actions={{
          onChange: (value) => actions?.onTaskDueDateChange?.(item.taskId!, value),
        }}
      />
    {/if}

    {#if item.person}
      <span class="flex min-w-0 items-center gap-1.5" title={item.person.name}>
        <PersonAvatar name={item.person.name} personId={item.person.id} ui={{ size: 'sm' }} />
        {#if variant === 'row'}
          <span class="text-muted-foreground hidden max-w-28 truncate text-xs sm:inline">
            {item.person.name}
          </span>
        {/if}
      </span>
    {/if}

    <div class="flex items-center gap-1.5">
      <StatusBadge
        data={{ label: item.statusLabel }}
        ui={{ tone: item.statusTone, size: 'sm' }}
      />
      {#if isEditableDeliverable}
        <Pencil class="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
      {:else if item.isExternal && item.href}
        <ArrowUpRight class="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
      {/if}
    </div>
  </div>
{/snippet}

{#snippet inner()}
  {@render mainInfo(true)}
  {@render rightMeta()}
{/snippet}

{#if isEditableDeliverable && item.deliverable}
  <button
    type="button"
    class={containerClass}
    onmouseenter={() => actions?.onHover?.(item.key)}
    onmouseleave={() => actions?.onHover?.(null)}
    onfocus={() => actions?.onHover?.(item.key)}
    onblur={() => actions?.onHover?.(null)}
    onclick={() => actions?.onEditDeliverable?.(item.projectId, item.deliverable!)}
    aria-label={`Editar entrega ${item.title}`}
  >
    {@render inner()}
  </button>
{:else if isEditableTaskDeadline}
  <div
    class={containerClass}
    role="presentation"
    onmouseenter={() => actions?.onHover?.(item.key)}
    onmouseleave={() => actions?.onHover?.(null)}
  >
    {#if item.href}
      <a
        href={item.href}
        class="focus-visible:ring-ring/50 rounded-control min-w-0 flex-1 focus-visible:ring-3 focus-visible:outline-none"
        onfocus={() => actions?.onHover?.(item.key)}
        onblur={() => actions?.onHover?.(null)}
      >
        {@render mainInfo(false)}
      </a>
    {:else}
      {@render mainInfo(false)}
    {/if}
    {@render rightMeta()}
  </div>
{:else if item.href}
  <a
    href={item.href}
    target={item.isExternal ? '_blank' : undefined}
    rel={item.isExternal ? 'noopener noreferrer' : undefined}
    class={containerClass}
    onmouseenter={() => actions?.onHover?.(item.key)}
    onmouseleave={() => actions?.onHover?.(null)}
    onfocus={() => actions?.onHover?.(item.key)}
    onblur={() => actions?.onHover?.(null)}
  >
    {@render inner()}
  </a>
{:else}
  <div
    class={containerClass}
    role="presentation"
    onmouseenter={() => actions?.onHover?.(item.key)}
    onmouseleave={() => actions?.onHover?.(null)}
  >
    {@render inner()}
  </div>
{/if}
