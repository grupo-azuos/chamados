<!--
  @component
  SEÇÃO DE TAREFAS DE SISTEMA NO MODAL DO CRONOGRAMA — escolhe várias tarefas pelo seletor
  múltiplo canônico com busca (`AzuosMultiSelectField`, skill `select-standard`) e exibe os
  atalhos clicáveis das tarefas vinculadas, com aviso explícito caso a lista do servidor ultrapasse
  o limite carregado (`CONTRIBUTING §15`).

  - `data`: `linked`, `available`, `selectedIds`, `hasMoreAvailable`, `hasMoreLinked`.
  - `state`: `isLoading`, `isMutating`, `isDisabled`, `error`.
  - `actions`: `onSelectionChange`, `onUnlink`.
-->
<script lang="ts" module>
  import { type ScheduleEventTaskSummary } from '$lib/hooks/use-schedule-event-tasks/use-schedule-event-tasks.svelte';

  export type AzuosScheduleEventTasksSectionProps = {
    data: {
      linked: ScheduleEventTaskSummary[];
      available: ScheduleEventTaskSummary[];
      selectedIds: string[];
      hasMoreAvailable?: boolean;
      hasMoreLinked?: boolean;
    };
    state?: {
      isLoading?: boolean;
      isMutating?: boolean;
      isDisabled?: boolean;
      error?: string | null;
    };
    actions: {
      onSelectionChange: (ids: string[]) => void;
      onUnlink: (task: ScheduleEventTaskSummary) => void;
    };
  };
</script>

<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { TASK_STATUS_LABELS } from '@template/shared/domain/task-flow.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import MultiSelectField from '$lib/components/azuos-multi-select-field/azuos-multi-select-field.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';

  let { data, state: sectionState, actions }: AzuosScheduleEventTasksSectionProps = $props();

  const isLocked = $derived(Boolean(sectionState?.isMutating || sectionState?.isDisabled));
  const options = $derived(
    data.available.map((task) => ({ value: String(task.id), label: task.title })),
  );
</script>

<fieldset class="flex flex-col gap-2.5">
  <legend class="text-muted-foreground mb-1 text-sm font-medium">
    Tarefas de Sistema vinculadas
  </legend>

  {#if sectionState?.error}
    <ErrorState data={{ message: sectionState.error }} ui={{ variant: 'inline' }} />
  {/if}

  <div class="flex flex-col gap-1.5">
    <span class="text-foreground text-sm font-medium">Vincular tarefas de Sistema</span>
    <MultiSelectField
      data={{
        values: data.selectedIds,
        options,
        placeholder: sectionState?.isLoading
          ? 'Carregando tarefas…'
          : 'Selecionar tarefas de Sistema',
        noun: 'tarefas',
      }}
      ui={{ ariaLabel: 'Tarefas de Sistema vinculadas', className: 'w-full' }}
      state={{ isDisabled: isLocked || sectionState?.isLoading }}
      actions={{ onChange: actions.onSelectionChange }}
    />
  </div>

  {#if data.hasMoreAvailable || data.hasMoreLinked}
    <p role="status" class="text-muted-foreground text-xs">
      Mostrando as primeiras tarefas de Sistema carregadas. Para vincular outras, abra a tarefa em
      Sistema → Tarefas.
    </p>
  {/if}

  {#if data.linked.length > 0}
    <ul class="flex flex-col gap-1.5" aria-label="Tarefas vinculadas">
      {#each data.linked as task (task.id)}
        <li class="rounded-control bg-muted flex items-center justify-between gap-2 px-3 py-1.5">
          <a
            href={`/system/tasks/${task.id}`}
            class="text-primary min-w-0 flex-1 truncate text-sm font-medium hover:underline"
          >
            {task.title}
          </a>
          <StatusBadge
            data={{ label: TASK_STATUS_LABELS[task.status] }}
            ui={{ tone: task.status === 'done' ? 'success' : 'info' }}
          />
          <ActionButton
            data={{ label: `Desvincular ${task.title}` }}
            ui={{ variant: 'ghost', icon: X, isIconOnly: true, size: 'sm' }}
            state={{ isDisabled: isLocked }}
            actions={{ onClick: () => actions.onUnlink(task) }}
          />
        </li>
      {/each}
    </ul>
  {/if}
</fieldset>
