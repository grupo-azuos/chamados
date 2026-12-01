<!--
  @component
  ESCOLHER CHAMADO NUM DIÁLOGO DE BUSCA — espelho do `AzuosComputerSearchField`. O campo mostra
  o chamado escolhido; o clique abre um diálogo amplo com busca por protocolo/descrição/solicitante
  e filtros por departamento e solicitante (`AzuosPersonPickerField`, regra `select-standard`). A
  escolha só vale ao clicar em Aplicar.

  Função pura de props: não busca na API e não navega.
-->
<script lang="ts" module>
  import {
    ticketStatusLabel,
    ticketStatusTone,
    type TicketStatus,
  } from '@template/shared/domain/ticket-status.util';

  import { normalizeSearch } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
  import { distinctPeople } from '$lib/utils/data-view-filter.util';

  export type AzuosTicketSearchOption = {
    value: string;
    protocol: string;
    label: string;
    description?: string | null;
    requesterName?: string | null;
    assignee?: string | null;
    department?: string | null;
    status?: TicketStatus | null;
  };

  export type AzuosTicketSearchFieldProps = {
    data: {
      value: string;
      options: AzuosTicketSearchOption[];
      extraOption?: { value: string; label: string } | null;
    };
    ui: {
      ariaLabel: string;
      placeholder?: string;
      dialogTitle?: string;
      searchPlaceholder?: string;
    };
    state?: { isDisabled?: boolean; isLoading?: boolean; isInvalid?: boolean };
    actions: { onChange: (value: string) => void };
  };

  function ticketSearchText(option: AzuosTicketSearchOption): string {
    return normalizeSearch(
      [
        option.protocol,
        option.label,
        option.description,
        option.requesterName,
        option.assignee,
        option.department,
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  /** Filtra chamados por texto (protocolo, descrição, solicitante, responsável e departamento) e filtros. */
  export function filterTickets(
    options: readonly AzuosTicketSearchOption[],
    term: string,
    department = '',
    requester = '',
  ): AzuosTicketSearchOption[] {
    const wanted = normalizeSearch(term);
    const wantedRequester = normalizeSearch(requester);

    return options.filter((option) => {
      if (department && option.department !== department) return false;
      if (wantedRequester && normalizeSearch(option.requesterName ?? '') !== wantedRequester) {
        return false;
      }

      return !wanted || ticketSearchText(option).includes(wanted);
    });
  }

  function ticketMetaOf(option: AzuosTicketSearchOption): string {
    const parts = [
      option.requesterName ? `Solic.: ${option.requesterName}` : null,
      option.assignee ? `Resp.: ${option.assignee}` : null,
      option.department,
    ].filter(Boolean);

    return parts.join(' · ') || 'Sem solicitante nem departamento';
  }
</script>

<script lang="ts">
  import SearchIcon from '@lucide/svelte/icons/search';
  import TicketIcon from '@lucide/svelte/icons/ticket';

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
  import PersonPickerField from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: fieldState, actions }: AzuosTicketSearchFieldProps = $props();

  let isOpen = $state(false);
  let term = $state('');
  let department = $state('');
  let requester = $state('');
  let draftValue = $state('');

  const selected = $derived(
    data.options.find((option) => option.value === data.value) ??
      (data.extraOption && data.extraOption.value === data.value ? data.extraOption : null),
  );
  const visible = $derived(filterTickets(data.options, term, department, requester));
  const departments = $derived(
    [
      ...new Set(
        data.options
          .map((option) => option.department)
          .filter((value): value is string => Boolean(value)),
      ),
    ]
      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
      .map((value) => ({ value, label: value })),
  );
  const requesters = $derived(
    distinctPeople(data.options.map((option) => ({ name: option.requesterName }))),
  );
  const isDisabled = $derived(Boolean(fieldState?.isDisabled || fieldState?.isLoading));

  function open(): void {
    if (isDisabled) return;
    term = '';
    department = '';
    requester = '';
    draftValue = data.value;
    isOpen = true;
  }

  function apply(): void {
    const next = draftValue || data.extraOption?.value || '';
    isOpen = false;
    term = '';
    if (next !== data.value) actions.onChange(next);
  }
</script>

<button
  type="button"
  data-slot="ticket-search-trigger"
  aria-label={ui.ariaLabel}
  aria-haspopup="dialog"
  aria-expanded={isOpen}
  disabled={isDisabled}
  onclick={open}
  class="control-lg rounded-control bg-muted text-foreground hover:bg-hover-veil inline-flex w-full max-w-full min-w-0 cursor-pointer items-center gap-2 px-3 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
>
  <TicketIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
  <span class={cn('min-w-0 flex-1 truncate', !selected && 'text-muted-foreground')}>
    {selected?.label ?? ui.placeholder ?? 'Escolha o chamado'}
  </span>
  <SearchIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
</button>

{#if isOpen}
  <Dialog open={true} onOpenChange={(next: boolean) => (next ? undefined : (isOpen = false))}>
    <DialogContent class="sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>{ui.dialogTitle ?? 'Escolher chamado'}</DialogTitle>
        <DialogDescription>
          Busque por protocolo, descrição ou solicitante, filtre por departamento ou solicitante e aplique.
        </DialogDescription>
      </DialogHeader>

      <div class="grid grid-cols-1 gap-3 md:grid-cols-[1fr_13rem_14rem]">
        <TextField
          data={{
            label: 'Buscar',
            name: 'ticketSearch',
            value: term,
            placeholder: ui.searchPlaceholder ?? 'Protocolo, descrição ou solicitante…',
          }}
          actions={{ onChange: (value: string) => (term = value) }}
        />
        <FilterField data={{ label: 'Departamento' }}>
          <OptionPicker
            data={{ value: department, options: departments }}
            ui={{
              ariaLabel: 'Departamento do chamado',
              allLabel: 'Todos os departamentos',
              fullWidth: true,
              mode: 'combobox',
              searchPlaceholder: 'Buscar departamento…',
            }}
            actions={{ onChange: (value: string) => (department = value) }}
          />
        </FilterField>
        <FilterField data={{ label: 'Solicitante' }}>
          <PersonPickerField
            data={{
              value: requester,
              people: requesters,
              leading: [{ value: '', label: 'Todos os solicitantes' }],
            }}
            ui={{
              ariaLabel: 'Solicitante do chamado',
              placeholder: 'Todos os solicitantes',
              className: 'w-full',
            }}
            actions={{ onChange: (value: string) => (requester = value) }}
          />
        </FilterField>
      </div>

      {#if fieldState?.isLoading}
        <div class="flex flex-col gap-2" aria-busy="true" aria-label="Carregando os chamados">
          {#each [0, 1, 2, 3] as index (index)}
            <Skeleton class="h-12 w-full" />
          {/each}
        </div>
      {:else if visible.length === 0}
        <EmptyState
          data={{
            title: 'Nenhum chamado encontrado',
            description: 'Confira a busca, o departamento ou o solicitante escolhido.',
          }}
          ui={{ icon: TicketIcon }}
        />
      {:else}
        <ul
          class="divide-border grid max-h-[55vh] grid-cols-1 divide-y overflow-y-auto md:grid-cols-2 md:gap-x-6"
          aria-label="Chamados encontrados"
        >
          {#each visible as option (option.value)}
            {@const isSelected = draftValue === option.value}
            <li class="flex items-center justify-between gap-3 px-1 py-1.5">
              <CheckboxField
                data={{
                  label: option.label,
                  name: `ticketChoice${option.value}`,
                  isChecked: isSelected,
                  description: ticketMetaOf(option),
                }}
                ui={{ className: 'min-w-0 flex-1' }}
                actions={{ onChange: () => (draftValue = isSelected ? '' : option.value) }}
              />
              {#if option.status}
                <span class="shrink-0">
                  <StatusBadge
                    data={{ label: ticketStatusLabel(option.status) }}
                    ui={{ tone: ticketStatusTone(option.status), size: 'sm' }}
                  />
                </span>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}

      <DialogFooter class="items-center gap-2 sm:justify-between">
        <p class="text-ink-700 text-sm font-medium" role="status">
          {draftValue ? '1 chamado selecionado' : (data.extraOption?.label ?? 'Nenhum chamado selecionado')}
          {#if draftValue}
            <ActionButton
              data={{ label: 'Limpar' }}
              ui={{ variant: 'ghost', size: 'sm', className: 'ml-2' }}
              actions={{ onClick: () => (draftValue = '') }}
            />
          {/if}
        </p>
        <div class="flex gap-2">
          <ActionButton
            data={{ label: 'Cancelar' }}
            ui={{ variant: 'secondary' }}
            actions={{ onClick: () => (isOpen = false) }}
          />
          <ActionButton
            data={{ label: 'Aplicar' }}
            state={{ isDisabled: !data.extraOption && !draftValue }}
            actions={{ onClick: apply }}
          />
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
{/if}
