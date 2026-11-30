<!--
  @component
  A BARRA DE FILTROS de uma lista — o cartão de filtros do grupo (`AzuosCollapsibleFilters`, o de
  Empresas do paralegal), alimentado por uma lista de campos. É o mesmo desenho no Inventário, nas
  filas de chamados e nas tarefas.

  À vista, o que se usa toda hora: a busca e um filtro principal em lista suspensa (o departamento),
  com o botão "Filtros" — que conta quantos dos escondidos estão ligados — e o "Limpar filtros" na
  mesma linha. O resto mora atrás do botão, numa grade que INTERCALA pastilhas (`pills`, poucas
  opções) e listas suspensas (`select`, muitas). A troca tabela/cards NÃO mora aqui: ela é da barra
  da lista (`AzuosListToolbar`), logo acima da lista.

  Função pura de props. O único estado próprio é visual — o cartão aberto ou fechado.

  Props: `data` traz a busca, o filtro principal, os filtros, as etiquetas (quantos estão ligados)
  e se há o que limpar; `ui` traz o nome da região e as colunas; `state.isFilteredOut` avisa que o
  filtro escondeu tudo (aí quem oferece "Limpar filtros" é o aviso de lista vazia); `actions`
  recebe a busca, a troca de filtro e o limpar. `toggles` é a faixa de baixo, sempre à vista, com o
  que a lista MOSTRA (de quem, em uso ou arquivadas). `primaryField` permite compor outro campo
  principal, como o período, mantendo a mesma barra de busca e filtros.

  O PAINEL "TODOS OS FILTROS" DA TELA DE DADOS (`ui.layout: 'popover'`, skill `ui-standards`): a
  barra fica só com a busca, o filtro em destaque e o botão "Filtros" com a contagem; os outros
  filtros moram num painel que FLUTUA embaixo do botão, em DUAS COLUNAS, com o "Limpar tudo"
  (`actions.onClearPanel`) no topo. Nada abre embaixo da barra, e não há etiquetas: a contagem vem
  de `data.activeCount`. É o `AzuosFilterPanel` do template, nos campos deste.
-->
<script lang="ts" module>
  import type { Snippet } from 'svelte';
  import { type OptionPickerOption } from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
  import { type AzuosPersonPickerPerson } from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';

  /**
   * Um filtro do painel. `control` diz o formato: `pills` para poucas opções (escolha num
   * clique, à vista) e `select` para muitas (lista suspensa com busca). Alternar os dois na grade
   * é o desenho do painel.
   *
   * `person` é o filtro de PESSOA (regra `select-standard`): o campo de pessoa do sistema, com a
   * foto e busca, que guarda o id. Aí `people` traz as pessoas e `options` vira as opções que vêm
   * ANTES delas ("(Sem responsável)"), logo depois do "todos" de `allLabel`.
   */
  export type FilterPanelField = {
    key: string;
    label: string;
    control: 'pills' | 'select' | 'person';
    ariaLabel: string;
    /** O rótulo da opção "sem filtro" — "Todas", "Toda a saúde". */
    allLabel: string;
    value: string;
    options: OptionPickerOption[];
    searchPlaceholder?: string;
    /** As pessoas do filtro `person`. */
    people?: AzuosPersonPickerPerson[];
  };

  /** Uma etiqueta de filtro ligado: o que ela diz. Elas contam quantos estão ligados. */
  export type FilterPanelChip = { key: string; label: string };

  export type AzuosFilterPanelProps = {
    data: {
      search: { value: string; placeholder: string };
      /** O filtro que fica à vista, ao lado da busca. */
      primary?: FilterPanelField;
      fields: FilterPanelField[];
      /** As etiquetas dos filtros ligados (contam quantos estão). @default [] */
      chips?: FilterPanelChip[];
      /** Quantos filtros escondidos estão ligados, quando a tela já sabe (o painel flutuante). */
      activeCount?: number;
      /** Há o que limpar — inclusive a busca e o filtro principal, que não viram etiqueta. */
      canClear: boolean;
    };
    ui?: {
      /** O nome da região para o leitor de tela: "Filtros do inventário". */
      ariaLabel?: string;
      /**
       * Quantos filtros por linha na tela larga (3 é o padrão). Com 7 filtros, 4 por linha os
       * mantém em DUAS linhas — uma terceira linha empurra a lista para baixo da dobra.
       */
      columns?: 3 | 4;
      /**
       * `inline` (o padrão): o resto abre e fecha embaixo da barra. `popover`: o painel "Todos os
       * filtros" flutua embaixo do botão, em duas colunas — o da tela de dados.
       */
      layout?: 'inline' | 'popover';
      /** O título do painel flutuante. @default 'Todos os filtros' */
      panelTitle?: string;
    };
    state?: {
      /** O filtro escondeu tudo: quem oferece "Limpar filtros" é o aviso de lista vazia. */
      isFilteredOut?: boolean;
    };
    actions: {
      onSearchChange: (search: string) => void;
      onFieldChange: (key: string, value: string) => void;
      onClearFilters: () => void;
      /** O "Limpar tudo" do painel flutuante: só os filtros dele voltam ao padrão. */
      onClearPanel?: () => void;
    };
    /** Campo principal composto pela tela, como um período, no lugar de `data.primary`. */
    primaryField?: Snippet;
    /** A faixa de baixo, sempre à vista: o que a lista MOSTRA ("Da equipe / Minhas"). */
    toggles?: Snippet;
  };
</script>

<script lang="ts">
  import Search from '@lucide/svelte/icons/search';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
  import X from '@lucide/svelte/icons/x';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import CollapsibleFilters, {
    filtersLabelOf,
  } from '$lib/components/azuos-collapsible-filters/azuos-collapsible-filters.svelte';
  import FilterField from '$lib/components/azuos-filter-field/azuos-filter-field.svelte';
  import InputGroup from '$lib/components/azuos-input-group/azuos-input-group.svelte';
  import OptionPicker from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
  import PersonPickerField from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
  import * as Popover from '$lib/components/ui/popover';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: panelState, actions, toggles, primaryField }: AzuosFilterPanelProps = $props();

  /**
   * Pastilhas com até três escolhas (contando "todas") dividem a largura da célula, como
   * colunas. Com mais, ficam do tamanho das opções — esticadas, sobrava faixa vazia.
   */
  function fillsCell(field: FilterPanelField): boolean {
    return field.control !== 'pills' || field.options.length + 1 <= 3;
  }

  const activeCount = $derived(data.activeCount ?? data.chips?.length ?? 0);
  const isPopover = $derived(ui?.layout === 'popover');
  const panelTitle = $derived(ui?.panelTitle ?? 'Todos os filtros');

  /* Aberto ou fechado é estado só de TELA. O botão é o `AzuosActionButton` do sistema, que não
     repassa props de gatilho: ele abre e fecha pelo clique, e o painel se ancora nele. O clique NO
     BOTÃO não conta como "clique fora" — senão o painel fechava no apertar e reabria no soltar. */
  let isPanelOpen = $state(false);
  let anchor = $state<HTMLElement | null>(null);

  function keepOpenOnAnchor(event: PointerEvent) {
    if (anchor?.contains(event.target as Node)) event.preventDefault();
  }
</script>

{#snippet personField(field: FilterPanelField)}
  <PersonPickerField
    data={{
      value: field.value,
      people: field.people ?? [],
      leading: [{ value: '', label: field.allLabel }, ...field.options],
    }}
    ui={{ ariaLabel: field.ariaLabel, placeholder: field.allLabel, className: 'w-full' }}
    actions={{ onChange: (value: string) => actions.onFieldChange(field.key, value) }}
  />
{/snippet}

{#snippet primary()}
  <InputGroup
    data={{
      label: 'Buscar',
      name: 'search',
      value: data.search.value,
      placeholder: data.search.placeholder,
    }}
    actions={{ onChange: actions.onSearchChange }}
  >
    {#snippet prefix()}
      <Search class="text-muted-foreground size-4" aria-hidden="true" />
    {/snippet}
  </InputGroup>

  {#if primaryField}
    {@render primaryField()}
  {:else if data.primary}
    {@const field = data.primary}
    <FilterField data={{ label: field.label }} ui={{ className: 'sm:w-full' }}>
      <!-- O filtro de PESSOA à vista é o campo de pessoa, com a foto: desenhado como lista comum,
           ele lia só `options` (vazio num filtro de pessoa) e abria só com "Todos os
           responsáveis", sem ninguém para escolher. -->
      {#if field.control === 'person'}
        {@render personField(field)}
      {:else}
        <OptionPicker
          data={{ value: field.value, options: field.options }}
          ui={{
            ariaLabel: field.ariaLabel,
            allLabel: field.allLabel,
            mode: 'combobox',
            fullWidth: true,
            searchPlaceholder: field.searchPlaceholder ?? 'Buscar…',
          }}
          actions={{ onChange: (value: string) => actions.onFieldChange(field.key, value) }}
        />
      {/if}
    </FilterField>
  {/if}
{/snippet}

{#snippet more()}
  <!-- A grade INTERCALA pastilhas (poucas opções, à vista num clique) e listas suspensas
       (muitas): 3 colunas no computador grande, 2 no tablet e 1 no celular, todas com a altura
       de campo do sistema. No celular as pastilhas viram lista, pelo próprio seletor. -->
  <div
    class={[
      'grid min-w-0 items-end gap-3 sm:grid-cols-2',
      ui?.columns === 4 ? 'lg:grid-cols-3 xl:grid-cols-4' : 'xl:grid-cols-3',
    ]}
  >
    {#each data.fields as field (field.key)}
      <FilterField
        data={{ label: field.label }}
        ui={{ className: fillsCell(field) ? 'sm:w-full' : 'items-start sm:w-full' }}
      >
        {#if field.control === 'person'}
          {@render personField(field)}
        {:else}
          <OptionPicker
            data={{ value: field.value, options: field.options }}
            ui={{
              ariaLabel: field.ariaLabel,
              allLabel: field.allLabel,
              mode: field.control === 'select' ? 'combobox' : 'auto',
              fullWidth: fillsCell(field),
              searchPlaceholder: field.searchPlaceholder ?? 'Buscar…',
            }}
            actions={{ onChange: (value: string) => actions.onFieldChange(field.key, value) }}
          />
        {/if}
      </FilterField>
    {/each}
  </div>
{/snippet}

{#snippet floatingPanel()}
  <span bind:this={anchor} class="inline-flex shrink-0">
    <ActionButton
      data={{ label: filtersLabelOf(activeCount) }}
      ui={{
        variant: 'secondary',
        size: 'lg',
        icon: SlidersHorizontal,
        className: cn((isPanelOpen || activeCount > 0) && 'bg-primary-soft text-primary'),
      }}
      state={{ isPressed: isPanelOpen }}
      actions={{ onClick: () => (isPanelOpen = !isPanelOpen) }}
    />
  </span>
  <Popover.Root bind:open={isPanelOpen}>
    <!-- Centralizado embaixo do botão (regra dos menus), na largura de duas colunas e nunca além da
         tela no celular, onde as colunas viram uma. -->
    <Popover.Content
      customAnchor={anchor}
      align="center"
      sideOffset={6}
      aria-label={panelTitle}
      onInteractOutside={keepOpenOnAnchor}
      class="rounded-dialog bg-popover ring-foreground/8 w-[min(40rem,calc(100vw-2rem))] gap-0 border-transparent p-5 shadow-xl ring-1"
    >
      <div class="mb-4 flex items-center justify-between gap-3">
        <h2 class="text-foreground text-base font-semibold">{panelTitle}</h2>
        <ActionButton
          data={{ label: 'Limpar tudo' }}
          ui={{ variant: 'ghost', size: 'sm', icon: X }}
          state={{ isDisabled: activeCount === 0 }}
          actions={{ onClick: () => (actions.onClearPanel ?? actions.onClearFilters)() }}
        />
      </div>
      <div class="grid grid-cols-1 items-end gap-x-4 gap-y-3 sm:grid-cols-2">
        {#each data.fields as field (field.key)}
          <FilterField data={{ label: field.label }} ui={{ className: 'sm:w-full' }}>
            {#if field.control === 'person'}
              {@render personField(field)}
            {:else}
              <OptionPicker
                data={{ value: field.value, options: field.options }}
                ui={{
                  ariaLabel: field.ariaLabel,
                  allLabel: field.allLabel,
                  mode: field.control === 'select' ? 'combobox' : 'auto',
                  fullWidth: true,
                  searchPlaceholder: field.searchPlaceholder ?? 'Buscar…',
                }}
                actions={{ onChange: (value: string) => actions.onFieldChange(field.key, value) }}
              />
            {/if}
          </FilterField>
        {/each}
      </div>
    </Popover.Content>
  </Popover.Root>
{/snippet}

<!-- "Limpar filtros" fica na linha de cima, ao lado do "Filtros" (como no paralegal). Quando o
     filtro escondeu tudo, quem o oferece é o aviso de lista vazia — dois botões iguais confundem. -->
<CollapsibleFilters
  data={{ label: ui?.ariaLabel ?? 'Filtros', activeCount }}
  state={{ hasFilter: data.canClear && !panelState?.isFilteredOut }}
  actions={{ onClear: actions.onClearFilters }}
  {primary}
  {toggles}
  children={data.fields.length > 0 && !isPopover ? more : undefined}
  panel={data.fields.length > 0 && isPopover ? floatingPanel : undefined}
/>
