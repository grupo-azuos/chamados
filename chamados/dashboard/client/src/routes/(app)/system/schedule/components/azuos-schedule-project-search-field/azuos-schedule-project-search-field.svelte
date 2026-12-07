<!--
  @component
  ESCOLHER O SISTEMA VINCULADO AO ITEM DA AGENDA NUM DIÁLOGO DE BUSCA — no formato do
  `AzuosTicketSearchField`. O campo mostra o sistema escolhido; o clique abre um diálogo amplo com
  busca por nome, descrição ou responsável e filtros por situação e responsável
  (`AzuosPersonPickerField`, regra `select-standard`). A escolha só vale ao clicar em Aplicar.

  Antes era um combobox: os nomes longos dos sistemas não cabiam na lista suspensa e as linhas se
  sobrepunham. No diálogo cada sistema ocupa a sua linha inteira.

  Função pura de props: não busca na API e não navega.
-->
<script lang="ts" module>
  import { softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';
  import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';

  import { normalizeSearch } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';

  export type AzuosScheduleProjectSearchFieldProps = {
    data: {
      value: string;
      projects: SoftwareProject[];
      extraOption?: { value: string; label: string } | null;
    };
    ui: {
      ariaLabel: string;
      placeholder?: string;
      dialogTitle?: string;
    };
    state?: { isDisabled?: boolean };
    actions: { onChange: (value: string) => void };
  };

  function projectSearchText(project: SoftwareProject): string {
    return normalizeSearch(
      [project.name, project.description, project.responsibleName].filter(Boolean).join(' '),
    );
  }

  /** Filtra sistemas por texto (nome, descrição e responsável), situação e responsável. */
  export function filterProjects(
    projects: readonly SoftwareProject[],
    term: string,
    status = '',
    responsible = '',
  ): SoftwareProject[] {
    const wanted = normalizeSearch(term);

    return projects.filter((project) => {
      if (status && project.status !== status) return false;
      if (responsible && (project.responsibleId ?? project.responsibleName) !== responsible) {
        return false;
      }

      return !wanted || projectSearchText(project).includes(wanted);
    });
  }

  function projectMetaOf(project: SoftwareProject): string {
    const parts = [
      project.responsibleName ? `Resp.: ${project.responsibleName}` : null,
      softwareProjectStatusLabel(project.status),
    ].filter(Boolean);

    return parts.join(' · ');
  }
</script>

<script lang="ts">
  import AppWindow from '@lucide/svelte/icons/app-window';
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
  import PersonPickerField from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import { distinctPeople } from '$lib/utils/data-view-filter.util';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: fieldState, actions }: AzuosScheduleProjectSearchFieldProps = $props();

  let isOpen = $state(false);
  let term = $state('');
  let status = $state('');
  let responsible = $state('');
  let draftValue = $state('');

  const selected = $derived(
    data.projects.find((project) => String(project.id) === data.value)?.name ??
      (data.extraOption && data.extraOption.value === data.value ? data.extraOption.label : null),
  );
  const visible = $derived(filterProjects(data.projects, term, status, responsible));
  const statuses = $derived(
    [...new Set(data.projects.map((project) => project.status))]
      .map((value) => ({ value, label: softwareProjectStatusLabel(value) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')),
  );
  const responsibles = $derived(
    distinctPeople(
      data.projects.map((project) => ({
        id: project.responsibleId ?? undefined,
        name: project.responsibleName,
      })),
    ),
  );
  const isDisabled = $derived(Boolean(fieldState?.isDisabled));

  function open(): void {
    if (isDisabled) return;
    term = '';
    status = '';
    responsible = '';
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
  data-slot="schedule-project-search-trigger"
  aria-label={ui.ariaLabel}
  aria-haspopup="dialog"
  aria-expanded={isOpen}
  disabled={isDisabled}
  onclick={open}
  class="control-lg rounded-control bg-muted text-foreground hover:bg-hover-veil inline-flex w-full max-w-full min-w-0 cursor-pointer items-center gap-2 px-3 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
>
  <AppWindow class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
  <span class={cn('min-w-0 flex-1 truncate', !selected && 'text-muted-foreground')}>
    {selected ?? ui.placeholder ?? 'Escolha o sistema'}
  </span>
  <SearchIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
</button>

{#if isOpen}
  <Dialog open={true} onOpenChange={(next: boolean) => (next ? undefined : (isOpen = false))}>
    <DialogContent class="sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>{ui.dialogTitle ?? 'Escolher sistema'}</DialogTitle>
        <DialogDescription>
          Busque por nome, descrição ou responsável, filtre por situação ou responsável e aplique.
        </DialogDescription>
      </DialogHeader>

      <div class="grid grid-cols-1 gap-3 md:grid-cols-[1fr_13rem_14rem]">
        <TextField
          data={{
            label: 'Buscar',
            name: 'projectSearch',
            value: term,
            placeholder: 'Nome, descrição ou responsável…',
          }}
          actions={{ onChange: (value: string) => (term = value) }}
        />
        <FilterField data={{ label: 'Situação' }}>
          <OptionPicker
            data={{ value: status, options: statuses }}
            ui={{
              ariaLabel: 'Situação do sistema',
              allLabel: 'Todas as situações',
              fullWidth: true,
              mode: 'combobox',
              searchPlaceholder: 'Buscar situação…',
            }}
            actions={{ onChange: (value: string) => (status = value) }}
          />
        </FilterField>
        <FilterField data={{ label: 'Responsável' }}>
          <PersonPickerField
            data={{
              value: responsible,
              people: responsibles,
              leading: [{ value: '', label: 'Todos os responsáveis' }],
            }}
            ui={{
              ariaLabel: 'Responsável pelo sistema',
              placeholder: 'Todos os responsáveis',
              className: 'w-full',
            }}
            actions={{ onChange: (value: string) => (responsible = value) }}
          />
        </FilterField>
      </div>

      {#if visible.length === 0}
        <EmptyState
          data={{
            title: 'Nenhum sistema encontrado',
            description: 'Confira a busca, a situação ou o responsável escolhido.',
          }}
          ui={{ icon: AppWindow }}
        />
      {:else}
        <ul
          class="divide-border grid max-h-[55vh] grid-cols-1 divide-y overflow-y-auto md:grid-cols-2 md:gap-x-6"
          aria-label="Sistemas encontrados"
        >
          {#each visible as project (project.id)}
            {@const value = String(project.id)}
            {@const isSelected = draftValue === value}
            <li class="flex items-center gap-3 px-1 py-1.5">
              <CheckboxField
                data={{
                  label: project.name,
                  name: `projectChoice${value}`,
                  isChecked: isSelected,
                  description: projectMetaOf(project),
                }}
                ui={{ className: 'min-w-0 flex-1' }}
                actions={{ onChange: () => (draftValue = isSelected ? '' : value) }}
              />
            </li>
          {/each}
        </ul>
      {/if}

      <DialogFooter class="items-center gap-2 sm:justify-between">
        <p class="text-ink-700 text-sm font-medium" role="status">
          {draftValue ? '1 sistema selecionado' : (data.extraOption?.label ?? 'Nenhum sistema selecionado')}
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
