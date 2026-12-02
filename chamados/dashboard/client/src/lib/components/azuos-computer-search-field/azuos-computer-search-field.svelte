<!--
  @component
  ESCOLHER O COMPUTADOR NUM DIÁLOGO DE BUSCA. O campo mostra a máquina escolhida; o clique abre um
  diálogo padrão de máquinas, com busca, departamento, seleção e Aplicar. A escolha só sai ao
  aplicar; cancelar preserva o valor anterior. O inventário tem centenas de máquinas parecidas: num menu suspenso estreito, o nome
  cortava e não dava para saber de qual sala era cada uma.

  A busca procura no nome, no código e no departamento, sem ligar para acento e maiúscula
  ("recepcao" acha "Recepção"). `data.extraOption` permite limpar a seleção pelo rodapé para usar
  "Outro equipamento" ou deixar sem vínculo.

  Função pura de props: a lista chega pronta. `data` leva o valor, as máquinas e a linha à parte;
  `ui`, o nome do campo e os textos; `state`, `isDisabled` e `isLoading`; `actions.onChange`
  recebe o valor escolhido.
-->
<script lang="ts" module>
  export type AzuosComputerSearchOption = {
    value: string;
    /** O texto do campo depois de escolhida. */
    label: string;
    /** O nome na lista (o apelido); sem ele, o `label`. */
    name?: string | null;
    /** O código da máquina: o nome do Windows, o que vem na etiqueta. */
    code?: string | null;
    department?: string | null;
    responsibleName?: string | null;
    isOnline?: boolean;
  };

  export type AzuosComputerSearchFieldProps = {
    data: {
      value: string;
      options: AzuosComputerSearchOption[];
      /** A escolha à parte, no topo da lista ("Outro equipamento"). */
      extraOption?: { value: string; label: string } | null;
    };
    ui: {
      ariaLabel: string;
      placeholder?: string;
      dialogTitle?: string;
      searchPlaceholder?: string;
    };
    state?: { isDisabled?: boolean; isLoading?: boolean };
    actions: { onChange: (value: string) => void };
  };

  /** O texto comparado pela busca: sem acento, em minúscula. */
  export function normalizeSearch(text: string): string {
    return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR').trim();
  }

  /** As máquinas que casam com o termo — no nome, no código ou no departamento. */
  export function filterComputers(
    options: readonly AzuosComputerSearchOption[],
    term: string,
  ): AzuosComputerSearchOption[] {
    const wanted = normalizeSearch(term);
    if (!wanted) return [...options];

    return options.filter((option) =>
      normalizeSearch(
        [option.name ?? option.label, option.label, option.code ?? '', option.department ?? '', option.responsibleName ?? ''].join(' '),
      ).includes(wanted),
    );
  }
</script>

<script lang="ts">
  import MonitorIcon from '@lucide/svelte/icons/monitor';
  import SearchIcon from '@lucide/svelte/icons/search';

  import ComputersDialog from '$lib/components/azuos-ticket-computers-dialog/azuos-ticket-computers-dialog.svelte';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: fieldState, actions }: AzuosComputerSearchFieldProps = $props();

  let isOpen = $state(false);
  let term = $state('');
  let department = $state('');
  let selectedIds = $state<number[]>([]);

  const selected = $derived(
    data.options.find((option) => option.value === data.value) ??
      (data.extraOption && data.extraOption.value === data.value ? data.extraOption : null),
  );
  const visible = $derived(filterComputers(data.options, term).filter((option) => !department || option.department === department));
  const departments = $derived([...new Set(data.options.map((option) => option.department).filter((value): value is string => Boolean(value)))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR')).map((value) => ({ value, label: value })));
  const isDisabled = $derived(Boolean(fieldState?.isDisabled || fieldState?.isLoading));

  function open(): void {
    if (isDisabled) return;
    term = '';
    department = '';
    selectedIds = data.value ? [Number(data.value)] : [];
    isOpen = true;
  }

  function apply(): void {
    const value = selectedIds.length ? String(selectedIds[0]) : data.extraOption?.value ?? '';
    isOpen = false;
    term = '';
    if (value !== data.value) actions.onChange(value);
  }
</script>

<button
  type="button"
  data-slot="computer-search-trigger"
  aria-label={ui.ariaLabel}
  aria-haspopup="dialog"
  aria-expanded={isOpen}
  disabled={isDisabled}
  onclick={open}
  class="control-lg rounded-control bg-muted text-foreground hover:bg-hover-veil inline-flex w-full max-w-full min-w-0 cursor-pointer items-center gap-2 px-3 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
>
  <MonitorIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
  <span class={cn('min-w-0 flex-1 truncate', !selected && 'text-muted-foreground')}>
    {selected?.label ?? ui.placeholder ?? 'Escolha o computador'}
  </span>
  <SearchIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
</button>

{#if isOpen}
  <ComputersDialog
    data={{
      computers: visible.map((option) => ({
        id: Number(option.value), label: option.name ?? option.label, hostname: option.code ?? '',
        responsibleName: option.responsibleName ?? null, department: option.department ?? null,
        isOnline: option.isOnline,
      })),
      selectedIds, search: term, department, departments,
    }}
    ui={{
      title: ui.dialogTitle ?? 'Escolher o computador',
      searchPlaceholder: ui.searchPlaceholder,
      description: 'Busque a máquina, marque uma opção e aplique. Nada muda antes de aplicar.',
      emptyLabel: data.extraOption?.label,
      clearLabel: data.extraOption?.label,
    }}
    state={{ isOpen: true, isLoading: fieldState?.isLoading, isSaving: fieldState?.isDisabled, isApplyDisabled: !data.extraOption && selectedIds.length === 0 }}
    actions={{
      onSearch: (value) => (term = value),
      onDepartmentChange: (value) => (department = value),
      onToggle: (id) => (selectedIds = selectedIds.includes(id) ? [] : [id]),
      onClearSelection: () => (selectedIds = []),
      onApply: apply,
      onClose: () => (isOpen = false),
    }}
  />
{/if}
