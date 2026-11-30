<!--
  @component
  ESCOLHER O COMPUTADOR NUM DIÁLOGO DE BUSCA. O campo mostra a máquina escolhida; o clique abre um
  diálogo com a busca em cima e a lista embaixo — o nome, o código (o nome do Windows, o da
  etiqueta) e o departamento de cada máquina —, e a escolha se faz no teclado (↑ ↓ e Enter) ou no
  clique. O inventário tem centenas de máquinas parecidas: num menu suspenso estreito, o nome
  cortava e não dava para saber de qual sala era cada uma.

  A busca procura no nome, no código e no departamento, sem ligar para acento e maiúscula
  ("recepcao" acha "Recepção"). A primeira linha pode ser uma escolha à parte (`data.extraOption`:
  "Outro equipamento"), que fica sempre à vista.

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
        [option.name ?? option.label, option.label, option.code ?? '', option.department ?? ''].join(' '),
      ).includes(wanted),
    );
  }
</script>

<script lang="ts">
  import CheckIcon from '@lucide/svelte/icons/check';
  import MonitorIcon from '@lucide/svelte/icons/monitor';
  import SearchIcon from '@lucide/svelte/icons/search';

  import CommandSearch from '$lib/components/azuos-command-search/azuos-command-search.svelte';
  import CommandSearchItem from '$lib/components/azuos-command-search-item/azuos-command-search-item.svelte';
  import { Dialog, DialogDescription, DialogHeader, DialogTitle } from '$lib/components/azuos-dialog/azuos-dialog';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: fieldState, actions }: AzuosComputerSearchFieldProps = $props();

  let isOpen = $state(false);
  let term = $state('');

  const selected = $derived(
    data.options.find((option) => option.value === data.value) ??
      (data.extraOption && data.extraOption.value === data.value ? data.extraOption : null),
  );
  const visible = $derived(filterComputers(data.options, term));
  const showsExtra = $derived(Boolean(data.extraOption) && !normalizeSearch(term));
  const isDisabled = $derived(Boolean(fieldState?.isDisabled || fieldState?.isLoading));

  function open(): void {
    if (isDisabled) return;
    term = '';
    isOpen = true;
  }

  function choose(value: string): void {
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

<Dialog open={isOpen} onOpenChange={(next: boolean) => (isOpen = next)}>
  <DialogContent class="sm:max-w-xl">
    <DialogHeader>
      <DialogTitle>{ui.dialogTitle ?? 'Escolher o computador'}</DialogTitle>
      <DialogDescription>Busque pelo nome, pelo código da etiqueta ou pelo departamento.</DialogDescription>
    </DialogHeader>

    <CommandSearch
      data={{ term }}
      ui={{
        placeholder: ui.searchPlaceholder ?? 'Buscar computador…',
        emptyLabel: 'Nenhum computador com esse nome, código ou departamento.',
        isFilteredOutside: true,
        className: 'bg-transparent [&_[data-slot=command-list]]:max-h-[min(24rem,55dvh)]',
      }}
      actions={{ onTermChange: (next: string) => (term = next) }}
    >
      {#if showsExtra && data.extraOption}
        {@const extra = data.extraOption}
        <CommandSearchItem
          data={{ value: `extra::${extra.label}` }}
          ui={{ className: 'rounded-control py-2' }}
          actions={{ onSelect: () => choose(extra.value) }}
        >
          <span class="min-w-0 flex-1 truncate font-medium">{extra.label}</span>
          {#if extra.value === data.value}
            <CheckIcon class="text-primary size-4" aria-hidden="true" />
          {/if}
        </CommandSearchItem>
      {/if}
      {#each visible as option (option.value)}
        <CommandSearchItem
          data={{ value: `${option.value}::${option.label}` }}
          ui={{ className: 'rounded-control py-2' }}
          actions={{ onSelect: () => choose(option.value) }}
        >
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="truncate font-medium">{option.name ?? option.label}</span>
            <span class="text-muted-foreground flex min-w-0 items-center gap-2 text-xs">
              {#if option.code}
                <span class="truncate font-mono">{option.code}</span>
              {/if}
              {#if option.code && option.department}
                <span aria-hidden="true">·</span>
              {/if}
              {#if option.department}
                <span class="truncate">{option.department}</span>
              {/if}
            </span>
          </span>
          {#if option.value === data.value}
            <CheckIcon class="text-primary size-4" aria-hidden="true" />
          {/if}
        </CommandSearchItem>
      {/each}
    </CommandSearch>
  </DialogContent>
</Dialog>
