<!--
  @component
  A TELA DE DADOS DO GRUPO — toda tela que lista registros, nos 13 sistemas, é esta montagem
  (skill `ui-standards`, "Tela de dados"). É o `AzuosDataView` do template, nos componentes deste
  sistema. De cima para baixo:

    1. CABEÇALHO: título, descrição, o ícone do menu e as ações (`headerActions`).
    2. CARDS PRINCIPAIS (normalmente quatro): o card de painel do grupo (`AzuosContentCard` com o
       número grande, na fileira `AzuosStatCardGrid`). Clicar filtra a lista; clicar de novo tira.
    3. OUTROS INDICADORES (`AzuosIndicatorChips`): selos coloridos no tom do assunto, que quebram
       linha. Clicar marca e filtra; vários valem juntos, e somam com o resto (E).
    4. A BARRA DE FILTROS, num cartão (`AzuosFilterPanel` no modo `popover`): a BUSCA avançada, o
       FILTRO EM DESTAQUE (`data.featured`) e o botão "Filtros" com a contagem, que abre o painel
       "Todos os filtros" com os campos de `data.panelFields` (combobox do projeto; pessoa com foto).
    5. A LISTA, nos dois modos (`AzuosListToolbar` + `AzuosTableViewToggle`), CARDS POR PADRÃO: a
       grade `card-grid` de cards clicáveis do mesmo tamanho, paginada (`cards`), ou a tabela com
       rolagem infinita e a linha inteira clicável (`table`). Com `board` e `state.isBoard`, o
       QUADRO (kanban) entra no lugar da lista — a barra e os filtros continuam valendo.

  O corpo segue a ordem de toda tela (early return): carregando → erro → vazio de verdade → o
  filtro escondeu tudo → a lista.

  Função pura de props. O estado (busca, filtros, card escolhido, indicadores, modo e página) mora
  no `useDataView` (`lib/hooks/use-data-view`), chamado pelo hook da tela; o desenho de cada
  registro (o card e a linha) é da feature, e entra pelos snippets `cards` e `table`.

  `ui.isSection`: a tela de dados DENTRO de uma tela maior (uma aba): sem o cabeçalho — quem está em
  volta já tem. O título vira o nome da seção, para o leitor de tela.
-->
<script lang="ts" module>
  import type { LucideIcon } from '@lucide/svelte';
  import type { Snippet } from 'svelte';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type AzuosIndicatorChip } from '$lib/components/azuos-indicator-chips/azuos-indicator-chips.svelte';
  import { type AzuosTableViewToggleProps } from '$lib/components/azuos-table-view-toggle/azuos-table-view-toggle.svelte';
  import { type AzuosViewModeToggleProps } from '$lib/components/azuos-view-mode-toggle/azuos-view-mode-toggle.svelte';
  import { type DataViewPaging } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type AzuosCardTone } from '$lib/utils/card-tone.util';

  export type AzuosDataViewCard = {
    key: string;
    label: string;
    value: number;
    /** A ressalva miúda ao lado do número ("tempo médio: 3 h"). */
    hint?: string | null;
    icon: LucideIcon;
    tone: AzuosCardTone;
  };

  export type AzuosDataViewProps = {
    data: {
      title: string;
      description?: string;
      /** O que está sendo listado, no singular e no plural: "chamado" / "chamados". */
      noun: [singular: string, plural: string];
      /** O gênero do substantivo, para "Nenhuma peça encontrada" concordar. @default 'masculine' */
      gender?: 'masculine' | 'feminine';
      cards: AzuosDataViewCard[];
      selectedCardKey: string | null;
      indicators: AzuosIndicatorChip[];
      selectedIndicatorKeys: readonly string[];
      search: { value: string; placeholder: string };
      /** O filtro em destaque, à vista na barra, ao lado da busca. */
      featured?: FilterPanelField;
      /** Os filtros do painel "Todos os filtros". Sem eles, não há botão "Filtros". */
      panelFields: FilterPanelField[];
      /** Quantos filtros do painel estão valendo — o número no botão "Filtros". */
      panelActiveCount: number;
      paging: DataViewPaging;
      /** O vazio de verdade (não existe registro nenhum): o que está vazio e o próximo passo. */
      empty: { title: string; description: string };
    };
    ui?: {
      /** O ícone do item do menu, ao lado do título. */
      icon?: LucideIcon;
      emptyIcon?: LucideIcon;
      className?: string;
      isSection?: boolean;
      /** As props do `AzuosTableViewToggle` (a terceira opção, "Ver em quadro", das filas). */
      toggle?: AzuosTableViewToggleProps;
      /** As props do `AzuosViewModeToggle` (abas de ícones unificadas para todos os modos). */
      viewToggle?: AzuosViewModeToggleProps;
    };
    state: {
      isLoading: boolean;
      isRefetching?: boolean;
      /** As contagens dos cards ainda não chegaram (quando vêm de outra consulta). */
      isCountsLoading?: boolean;
      error: string | null;
      /** Não existe registro nenhum: o próximo passo é cadastrar. */
      isEmpty: boolean;
      /** Existem registros, mas os filtros esconderam todos: o próximo passo é limpar. */
      isFilteredOut: boolean;
      /** Algum recorte está valendo (busca, destaque, painel, card ou indicador). */
      hasFilter: boolean;
      /** O quadro (`board`) no lugar da lista. */
      isBoard?: boolean;
    };
    actions: {
      onSearchChange: (search: string) => void;
      onFeaturedChange: (value: string) => void;
      onPanelFilterChange: (key: string, value: string) => void;
      onCardToggle: (key: string) => void;
      onIndicatorToggle: (key: string) => void;
      onClearPanel: () => void;
      onClearAll: () => void;
      onRetry: () => void;
      onPageChange: (page: number) => void;
      onLoadMore: () => void;
    };
    /** As ações do cabeçalho: a principal ("Cadastrar") e, se houver, as de exportar. */
    headerActions?: Snippet;
    /** O botão do vazio de verdade ("Cadastrar peça"). */
    emptyAction?: Snippet;
    /**
     * O que a tela já tinha ANTES dos números e que não é lista (o quadro de preventivas da
     * Manutenção): fica logo abaixo do cabeçalho, antes dos cards.
     */
    intro?: Snippet;
    /** O que vai entre a barra e a lista: o aviso de lista cortada, a falha de uma ação. */
    notice?: Snippet;
    /** Os cards da página (um `AzuosContentCard` clicável por registro), dentro da `card-grid`. */
    cards: Snippet;
    /** A tabela (`AzuosTable`) com as linhas que já rolaram. */
    table: Snippet;
    /** O quadro (kanban), quando a tela tem e ele está à vista (`state.isBoard`). */
    board?: Snippet;
  };

  /** "Nenhuma peça encontrada" / "Nenhum chamado encontrado". */
  export function notFoundTitleOf(
    noun: [string, string],
    gender: AzuosDataViewProps['data']['gender'],
  ): string {
    if (gender === 'feminine') return `Nenhuma ${noun[0]} encontrada`;

    return `Nenhum ${noun[0]} encontrado`;
  }
</script>

<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import SearchX from '@lucide/svelte/icons/search-x';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import FilterPanel from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import IndicatorChips from '$lib/components/azuos-indicator-chips/azuos-indicator-chips.svelte';
  import InfiniteScrollFooter from '$lib/components/azuos-infinite-scroll-footer/azuos-infinite-scroll-footer.svelte';
  import ListToolbar from '$lib/components/azuos-list-toolbar/azuos-list-toolbar.svelte';
  import PageHeader from '$lib/components/azuos-page-header/azuos-page-header.svelte';
  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';
  import StatCardGrid from '$lib/components/azuos-stat-card-grid/azuos-stat-card-grid.svelte';
  import { cn } from '$lib/utils/cn';

  let {
    data,
    ui,
    state: viewState,
    actions,
    headerActions,
    emptyAction,
    intro,
    notice,
    cards,
    table,
    board,
  }: AzuosDataViewProps = $props();

  const isTable = $derived(data.paging.layout === 'table');
  const showsBoard = $derived(Boolean(board && viewState.isBoard));
  const toolbarData = $derived({
    layout: showsBoard ? ('table' as const) : data.paging.layout,
    scroll: data.paging.scroll,
    pages: data.paging.pages,
    noun: data.noun,
    gender: data.gender,
  });

  /* "Limpar filtros" de um campo do painel ou do destaque: cada um volta pela chave dele. */
  function changeField(key: string, value: string) {
    if (data.featured && key === data.featured.key) return actions.onFeaturedChange(value);

    actions.onPanelFilterChange(key, value);
  }
</script>

{#if ui?.isSection}
  <section class={cn('flex w-full flex-col gap-5', ui.className)} aria-label={data.title}>
    {@render content()}
  </section>
{:else}
  <div class={cn('flex w-full flex-col gap-5', ui?.className)}>
    <PageHeader data={{ title: data.title, description: data.description }} ui={{ icon: ui?.icon }}>
      {@render headerActions?.()}
    </PageHeader>

    {@render content()}
  </div>
{/if}

<!-- Tudo abaixo do cabeçalho: cards, selos, barra de filtros, aviso e a lista. -->
{#snippet content()}
  {@render intro?.()}

  {#if data.cards.length > 0}
    <StatCardGrid data={{ items: data.cards }} ui={{ ariaLabel: `Resumo de ${data.noun[1]}` }}>
      {#snippet card(item)}
        <ContentCard
          data={{
            label: item.label,
            title: item.label,
            highlight: { value: item.value.toLocaleString('pt-BR'), hint: item.hint },
          }}
          ui={{ icon: item.icon, iconTone: item.tone }}
          state={{
            isSelected: data.selectedCardKey === item.key,
            isLoading: viewState.isLoading || viewState.isCountsLoading,
          }}
          actions={{ onOpen: () => actions.onCardToggle(item.key) }}
        />
      {/snippet}
    </StatCardGrid>
  {/if}

  <IndicatorChips
    data={{ items: data.indicators, selectedKeys: data.selectedIndicatorKeys }}
    state={{ isLoading: viewState.isLoading }}
    actions={{ onToggle: actions.onIndicatorToggle }}
  />

  <!-- O cartão da barra: a busca avançada, o filtro em destaque e o botão "Filtros". Quando o
       filtro escondeu tudo, quem oferece "Limpar filtros" é o aviso de lista vazia. -->
  <FilterPanel
    data={{
      search: data.search,
      primary: data.featured,
      fields: data.panelFields,
      activeCount: data.panelActiveCount,
      canClear: viewState.hasFilter,
    }}
    ui={{ ariaLabel: `Filtros de ${data.noun[1]}`, layout: 'popover' }}
    state={{ isFilteredOut: viewState.isFilteredOut }}
    actions={{
      onSearchChange: actions.onSearchChange,
      onFieldChange: changeField,
      onClearFilters: actions.onClearAll,
      onClearPanel: actions.onClearPanel,
    }}
  />

  {@render notice?.()}

  {@render body()}
{/snippet}

{#snippet body()}
  {#if viewState.isLoading}
    <!-- O esqueleto tem a FORMA da lista: sem isso, a tela pula quando o conteúdo chega. -->
    <div class="card-grid" aria-busy="true" aria-label={`Carregando ${data.noun[1]}`} data-slot="data-view-skeleton">
      {#each [0, 1, 2, 3, 4, 5] as slot (slot)}
        <div class="bg-card shadow-card rounded-surface flex flex-col gap-3 p-4">
          <Skeleton class="h-3 w-1/4" />
          <Skeleton class="h-4 w-2/3" />
          <Skeleton class="h-3 w-full" />
          <Skeleton class="mt-4 h-6 w-1/2" />
        </div>
      {/each}
    </div>
  {:else if viewState.error}
    <ErrorState
      data={{ title: `A lista de ${data.noun[1]} não carregou`, message: viewState.error }}
      state={{ isRetrying: viewState.isRefetching }}
      actions={{ onRetry: actions.onRetry }}
    />
  {:else if viewState.isEmpty}
    <EmptyState data={data.empty} ui={{ icon: ui?.emptyIcon ?? Plus }}>
      {@render emptyAction?.()}
    </EmptyState>
  {:else if viewState.isFilteredOut}
    <EmptyState
      data={{
        title: notFoundTitleOf(data.noun, data.gender),
        description: 'Nada combina com a busca, os filtros ou os indicadores escolhidos.',
      }}
      ui={{ icon: SearchX }}
    >
      <ActionButton
        data={{ label: 'Limpar filtros' }}
        ui={{ variant: 'secondary' }}
        actions={{ onClick: actions.onClearAll }}
      />
    </EmptyState>
  {:else}
    {@render list()}
  {/if}
{/snippet}

<!-- A lista no modo da vez, com a barra em cima e o pé que pagina (cards) ou pede mais (lista). -->
{#snippet list()}
  <section class="flex flex-col gap-3" aria-label={`Lista de ${data.noun[1]}`}>
    <ListToolbar data={toolbarData} ui={{ toggle: ui?.toggle, viewToggle: ui?.viewToggle }} actions={{ onPageChange: actions.onPageChange }} />

    {#if showsBoard}
      {@render board?.()}
    {:else if isTable}
      {@render table()}
      <!-- LISTA ROLA: o rodapé pede mais ao chegar no fim. -->
      <InfiniteScrollFooter
        data={data.paging.scroll}
        ui={{ itemNoun: { singular: data.noun[0], plural: data.noun[1] } }}
        state={{ isLoading: false, hasMore: data.paging.scroll.hasMore }}
        actions={{ onLoadMore: actions.onLoadMore }}
      />
    {:else}
      <!-- A grade padrão do grupo: de 1 a 4 por linha, todos os cards do mesmo tamanho. -->
      <div class="card-grid" data-slot="data-view-cards">{@render cards()}</div>
      <!-- CARD PAGINA: no pé dos cards, as páginas de novo. -->
      <ListToolbar data={toolbarData} ui={{ position: 'bottom' }} actions={{ onPageChange: actions.onPageChange }} />
    {/if}
  </section>
{/snippet}
