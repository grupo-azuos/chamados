import {
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  type DataViewPaging,
} from '$lib/hooks/use-data-view/use-data-view.svelte';

/**
 * O APOIO DOS TESTES E DAS HISTÓRIAS de toda tela de dados: a página, o estado e as ações de uma
 * tela qualquer, para cada teste dizer só o que muda. Dados inventados, sem regra nenhuma.
 */

/** Os cards (padrão) ou a lista, com tudo numa página só. */
export function dataViewPagingOf(layout: 'card' | 'table', total: number): DataViewPaging {
  return {
    layout,
    scroll: { loaded: total, totalItems: total, hasMore: false },
    pages: {
      page: 1,
      pageSize: 12,
      totalItems: total,
      totalPages: Math.max(1, Math.ceil(total / 12)),
    },
  };
}

/** O estado da tela de dados sem nenhum recorte, com as contagens que o teste passar. */
export function dataViewStateOf<TRow>(
  over: Partial<Omit<DataViewData<TRow>, 'rows' | 'visibleRows'>> = {},
): Omit<DataViewData<TRow>, 'rows' | 'visibleRows'> {
  return {
    paging: dataViewPagingOf('card', 1),
    search: '',
    featuredValue: '',
    panelValues: {},
    panelActiveCount: 0,
    cardKey: null,
    cardCounts: {},
    indicatorKeys: [],
    indicatorCounts: {},
    ...over,
  };
}

/** A lista carregada, sem recorte, sem corte e sem erro. */
export const SETTLED_DATA_VIEW: DataViewListState & { error: string | null } = {
  isLoading: false,
  isRefetching: false,
  isEmpty: false,
  isFilteredOut: false,
  hasFilter: false,
  isTruncated: false,
  error: null,
};

/** As ações da tela de dados, cada uma feita pela fábrica que o teste der (`vi.fn`, ou nada). */
export function dataViewActionsOf(make: () => () => void = () => () => {}): DataViewActions {
  return {
    onSearchChange: make(),
    onFeaturedChange: make(),
    onPanelFilterChange: make(),
    onClearPanel: make(),
    onCardToggle: make(),
    onIndicatorToggle: make(),
    onClearAll: make(),
    onPageChange: make(),
    onLoadMore: make(),
  };
}
