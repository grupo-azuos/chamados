<!--
  @component
  ESCOLHER VÁRIAS TAREFAS DE SISTEMA NUM DIÁLOGO DE BUSCA — no formato do `AzuosTicketSearchField`.
  O campo mostra quantas tarefas estão marcadas; o clique abre um diálogo amplo com busca pelo
  título e filtro por situação, cada tarefa na sua linha, com caixinha de marcar. A escolha só vale
  ao clicar em Aplicar.

  Antes era o seletor múltiplo suspenso: os títulos longos das tarefas não cabiam na lista e as
  linhas se sobrepunham. No diálogo cada tarefa ocupa a sua linha inteira.

  Função pura de props: não busca na API e não navega.
-->
<script lang="ts" module>
  import { TASK_STATUS_LABELS } from '@template/shared/domain/task-flow.util';

  import { normalizeSearch } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
  import { type ScheduleEventTaskSummary } from '$lib/hooks/use-schedule-event-tasks/use-schedule-event-tasks.svelte';

  export type AzuosScheduleTasksSearchFieldProps = {
    data: {
      values: string[];
      tasks: ScheduleEventTaskSummary[];
    };
    ui: {
      ariaLabel: string;
      placeholder?: string;
      dialogTitle?: string;
    };
    state?: { isDisabled?: boolean };
    actions: { onChange: (values: string[]) => void };
  };

  /** Filtra tarefas pelo título e pela situação. */
  export function filterTasks(
    tasks: readonly ScheduleEventTaskSummary[],
    term: string,
    status = '',
  ): ScheduleEventTaskSummary[] {
    const wanted = normalizeSearch(term);

    return tasks.filter((task) => {
      if (status && task.status !== status) return false;

      return !wanted || normalizeSearch(task.title).includes(wanted);
    });
  }

  /** O texto do rodapé e do campo: quantas tarefas estão marcadas. */
  export function selectedCountLabel(count: number): string {
    if (count === 0) return 'Nenhuma tarefa selecionada';
    if (count === 1) return '1 tarefa selecionada';

    return `${count} tarefas selecionadas`;
  }

  const STATUS_OPTIONS = Object.entries(TASK_STATUS_LABELS).map(([value, label]) => ({
    value,
    label,
  }));
</script>

<script lang="ts">
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import SearchIcon from '@lucide/svelte/icons/search';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import CheckboxField from '$lib/components/azuos-checkbox-field/azuos-checkbox-field.svelte';
  import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '$lib/components/azuos-dialog/azuos-dialog';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import FilterField from '$lib/components/azuos-filter-field/azuos-filter-field.svelte';
  import OptionPicker from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: fieldState, actions }: AzuosScheduleTasksSearchFieldProps = $props();

  let isOpen = $state(false);
  let term = $state('');
  let status = $state('');
  let draftValues = $state<string[]>([]);

  const visible = $derived(filterTasks(data.tasks, term, status));
  const isDisabled = $derived(Boolean(fieldState?.isDisabled));
  const triggerLabel = $derived(
    data.values.length > 0
      ? selectedCountLabel(data.values.length)
      : (ui.placeholder ?? 'Selecionar tarefas'),
  );

  function open(): void {
    if (isDisabled) return;
    term = '';
    status = '';
    draftValues = [...data.values];
    isOpen = true;
  }

  function toggle(value: string): void {
    draftValues = draftValues.includes(value)
      ? draftValues.filter((current) => current !== value)
      : [...draftValues, value];
  }

  function apply(): void {
    isOpen = false;
    term = '';
    const isSame =
      draftValues.length === data.values.length &&
      draftValues.every((value) => data.values.includes(value));
    if (!isSame) actions.onChange(draftValues);
  }
</script>

<button
  type="button"
  data-slot="schedule-tasks-search-trigger"
  aria-label={ui.ariaLabel}
  aria-haspopup="dialog"
  aria-expanded={isOpen}
  disabled={isDisabled}
  onclick={open}
  class="control-lg rounded-control bg-muted text-foreground hover:bg-hover-veil inline-flex w-full max-w-full min-w-0 cursor-pointer items-center gap-2 px-3 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
>
  <ListChecks class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
  <span class={cn('min-w-0 flex-1 truncate', data.values.length === 0 && 'text-muted-foreground')}>
    {triggerLabel}
  </span>
  <SearchIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
</button>

{#if isOpen}
  <Dialog open={true} onOpenChange={(next: boolean) => (next ? undefined : (isOpen = false))}>
    <DialogContent class="sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>{ui.dialogTitle ?? 'Escolher tarefas'}</DialogTitle>
        <DialogDescription>
          Busque pelo título, filtre pela situação, marque as tarefas e aplique.
        </DialogDescription>
      </DialogHeader>

      <div class="grid grid-cols-1 gap-3 md:grid-cols-[1fr_14rem]">
        <TextField
          data={{
            label: 'Buscar',
            name: 'taskSearch',
            value: term,
            placeholder: 'Título da tarefa…',
          }}
          actions={{ onChange: (value: string) => (term = value) }}
        />
        <FilterField data={{ label: 'Situação' }}>
          <OptionPicker
            data={{ value: status, options: STATUS_OPTIONS }}
            ui={{
              ariaLabel: 'Situação da tarefa',
              allLabel: 'Todas as situações',
              fullWidth: true,
            }}
            actions={{ onChange: (value: string) => (status = value) }}
          />
        </FilterField>
      </div>

      {#if visible.length === 0}
        <EmptyState
          data={{
            title: 'Nenhuma tarefa encontrada',
            description: 'Confira a busca ou a situação escolhida.',
          }}
          ui={{ icon: ListChecks }}
        />
      {:else}
        <ul
          class="divide-border grid max-h-[55vh] grid-cols-1 divide-y overflow-y-auto md:grid-cols-2 md:gap-x-6"
          aria-label="Tarefas encontradas"
        >
          {#each visible as task (task.id)}
            {@const value = String(task.id)}
            <li class="flex items-center justify-between gap-3 px-1 py-1.5">
              <CheckboxField
                data={{
                  label: task.title,
                  name: `taskChoice${value}`,
                  isChecked: draftValues.includes(value),
                  /* Com a linha de apoio a caixinha cresce com o título; sem ela, a altura é a da
                     régua (36px) e o título longo vazava por cima da tarefa de baixo. */
                  description: `Tarefa #${value}`,
                }}
                ui={{ className: 'min-w-0 flex-1' }}
                actions={{ onChange: () => toggle(value) }}
              />
              <span class="shrink-0">
                <StatusBadge
                  data={{ label: TASK_STATUS_LABELS[task.status] }}
                  ui={{ tone: task.status === 'done' ? 'success' : 'info', size: 'sm' }}
                />
              </span>
            </li>
          {/each}
        </ul>
      {/if}

      <DialogFooter class="items-center gap-2 sm:justify-between">
        <p class="text-ink-700 text-sm font-medium" role="status">
          {selectedCountLabel(draftValues.length)}
          {#if draftValues.length > 0}
            <ActionButton
              data={{ label: 'Limpar' }}
              ui={{ variant: 'ghost', size: 'sm', className: 'ml-2' }}
              actions={{ onClick: () => (draftValues = []) }}
            />
          {/if}
        </p>
        <div class="flex gap-2">
          <ActionButton
            data={{ label: 'Cancelar' }}
            ui={{ variant: 'secondary' }}
            actions={{ onClick: () => (isOpen = false) }}
          />
          <ActionButton data={{ label: 'Aplicar' }} actions={{ onClick: apply }} />
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
{/if}
