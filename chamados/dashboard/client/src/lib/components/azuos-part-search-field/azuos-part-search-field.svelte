<!--
  @component
  ESCOLHER PEÇA DO DEPÓSITO NUM DIÁLOGO DE BUSCA — espelho do `AzuosComputerSearchField`. O campo
  mostra a peça escolhida; o clique abre um diálogo amplo com busca por nome/categoria/condição,
  filtro de categoria e saldo na prateleira. A escolha só vale ao clicar em Aplicar.

  Função pura de props: não busca na API e não navega.
-->
<script lang="ts" module>
  import { normalizeSearch } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';

  export type AzuosPartSearchOption = {
    value: string;
    name: string;
    label: string;
    categoryLabel?: string | null;
    conditionLabel?: string | null;
    balance: number;
  };

  export type AzuosPartSearchFieldProps = {
    data: {
      value: string;
      options: AzuosPartSearchOption[];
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

  /** Filtra peças por texto (nome, categoria e condição) e categoria selecionada. */
  export function filterParts(
    options: readonly AzuosPartSearchOption[],
    term: string,
    category = '',
  ): AzuosPartSearchOption[] {
    const wanted = normalizeSearch(term);

    return options.filter((option) => {
      if (category && option.categoryLabel !== category) return false;
      if (!wanted) return true;

      return normalizeSearch(
        [option.name, option.label, option.categoryLabel ?? '', option.conditionLabel ?? ''].join(
          ' ',
        ),
      ).includes(wanted);
    });
  }

  function partMetaOf(option: AzuosPartSearchOption): string {
    return [option.categoryLabel, option.conditionLabel].filter(Boolean).join(' · ') || 'Estoque';
  }
</script>

<script lang="ts">
  import PackageIcon from '@lucide/svelte/icons/package';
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
  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: fieldState, actions }: AzuosPartSearchFieldProps = $props();

  let isOpen = $state(false);
  let term = $state('');
  let category = $state('');
  let draftValue = $state('');

  const selected = $derived(
    data.options.find((option) => option.value === data.value) ??
      (data.extraOption && data.extraOption.value === data.value ? data.extraOption : null),
  );
  const visible = $derived(filterParts(data.options, term, category));
  const categories = $derived(
    [
      ...new Set(
        data.options
          .map((option) => option.categoryLabel)
          .filter((value): value is string => Boolean(value)),
      ),
    ]
      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
      .map((value) => ({ value, label: value })),
  );
  const isDisabled = $derived(Boolean(fieldState?.isDisabled || fieldState?.isLoading));

  function open(): void {
    if (isDisabled) return;
    term = '';
    category = '';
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
  data-slot="part-search-trigger"
  aria-label={ui.ariaLabel}
  aria-haspopup="dialog"
  aria-expanded={isOpen}
  disabled={isDisabled}
  onclick={open}
  class="control-lg rounded-control bg-muted text-foreground hover:bg-hover-veil inline-flex w-full max-w-full min-w-0 cursor-pointer items-center gap-2 px-3 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
>
  <PackageIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
  <span class={cn('min-w-0 flex-1 truncate', !selected && 'text-muted-foreground')}>
    {selected?.label ?? ui.placeholder ?? 'Escolha a peça'}
  </span>
  <SearchIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
</button>

{#if isOpen}
  <Dialog open={true} onOpenChange={(next: boolean) => (next ? undefined : (isOpen = false))}>
    <DialogContent class="sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>{ui.dialogTitle ?? 'Escolher peça do estoque'}</DialogTitle>
        <DialogDescription>
          Busque a peça por nome ou categoria, marque uma opção e aplique. Nada muda antes de aplicar.
        </DialogDescription>
      </DialogHeader>

      <div class="grid grid-cols-1 gap-3 md:grid-cols-[1fr_16rem]">
        <TextField
          data={{
            label: 'Buscar',
            name: 'partSearch',
            value: term,
            placeholder: ui.searchPlaceholder ?? 'Nome da peça, categoria ou condição…',
          }}
          actions={{ onChange: (value: string) => (term = value) }}
        />
        <FilterField data={{ label: 'Categoria' }}>
          <OptionPicker
            data={{ value: category, options: categories }}
            ui={{
              ariaLabel: 'Categoria da peça',
              allLabel: 'Todas as categorias',
              fullWidth: true,
              mode: 'combobox',
              searchPlaceholder: 'Buscar categoria…',
            }}
            actions={{ onChange: (value: string) => (category = value) }}
          />
        </FilterField>
      </div>

      {#if fieldState?.isLoading}
        <div class="flex flex-col gap-2" aria-busy="true" aria-label="Carregando as peças">
          {#each [0, 1, 2, 3] as index (index)}
            <Skeleton class="h-12 w-full" />
          {/each}
        </div>
      {:else if visible.length === 0}
        <EmptyState
          data={{
            title: 'Nenhuma peça encontrada',
            description: 'Confira a busca ou a categoria escolhida.',
          }}
          ui={{ icon: PackageIcon }}
        />
      {:else}
        <ul
          class="divide-border grid max-h-[55vh] grid-cols-1 divide-y overflow-y-auto md:grid-cols-2 md:gap-x-6"
          aria-label="Peças do estoque"
        >
          {#each visible as option (option.value)}
            {@const isSelected = draftValue === option.value}
            <li class="flex items-center justify-between gap-3 px-1 py-1.5">
              <CheckboxField
                data={{
                  label: option.name,
                  name: `partChoice${option.value}`,
                  isChecked: isSelected,
                  description: partMetaOf(option),
                }}
                ui={{ className: 'min-w-0 flex-1' }}
                actions={{ onChange: () => (draftValue = isSelected ? '' : option.value) }}
              />
              <span class="shrink-0">
                <StatusBadge
                  data={{ label: `${option.balance} na prateleira` }}
                  ui={{ tone: option.balance === 0 ? 'danger' : 'success', size: 'sm' }}
                />
              </span>
            </li>
          {/each}
        </ul>
      {/if}

      <DialogFooter class="items-center gap-2 sm:justify-between">
        <p class="text-ink-700 text-sm font-medium" role="status">
          {draftValue ? '1 peça selecionada' : (data.extraOption?.label ?? 'Nenhuma peça selecionada')}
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
