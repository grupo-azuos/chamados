import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { type Part } from '@template/shared/schemas/part.schema';
import { derived, get, writable } from 'svelte/store';

import { page } from '$app/state';
import { readError } from '$lib/api/http-client';
import { partsApi } from '$lib/api/parts.api';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  serverSearchOf,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';

import { partDataViewConfig, shelfUnitsOf } from './part-data-view.util';

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type PartListView = Omit<DataViewData<Part>, 'rows' | 'visibleRows'>;

export type PartListModel = {
  data: {
    /** As que passaram na busca, nos filtros, no card e nos indicadores. */
    parts: Part[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleParts: Part[];
    /** Quantas existem no servidor — pode ser mais do que as que vieram. */
    total: number;
    /** Quantas vieram (até `MAX_PAGE_SIZE`). */
    fetched: number;
    /** Quantas peças há na prateleira, somando as que passaram nos recortes. */
    shelfUnits: number;
    view: PartListView;
  };
  state: DataViewListState & { error: string | null };
  actions: DataViewActions & { onRetry: () => void };
};

export const PARTS_QUERY_KEY = ['parts'] as const;

/**
 * O endereço que abre o depósito já filtrado: o "Sem estoque" do Painel leva a
 * `?outOfStockOnly=true` (e `?inStockOnly=true` para o contrário) — viram o card escolhido.
 */
export function partCardFromUrl(params: URLSearchParams): string | null {
  if (params.get('outOfStockOnly') === 'true') return 'out-of-stock';
  if (params.get('inStockOnly') === 'true') return 'in-stock';

  return null;
}

/** A categoria e a condição do endereço viram os filtros da abertura. */
export function partFiltersFromUrl(params: URLSearchParams): Record<string, string> | null {
  const values = Object.fromEntries(
    ['category', 'condition'].flatMap((key) => {
      const value = params.get(key);

      return value ? [[key, value]] : [];
    }),
  );

  return Object.keys(values).length > 0 ? values : null;
}

/**
 * Estado, consultas e handlers do depósito. ZERO marcação — a view recebe tudo por props e não sabe
 * de onde o dado veio (CONTRIBUTING §3).
 *
 * TELA DE DADOS (skill `ui-standards`): o depósito vem inteiro da API (até `MAX_PAGE_SIZE`), e a
 * busca avançada, a categoria, os filtros do painel, os cards e os indicadores são aplicados aqui,
 * pelo `useDataView`, com a definição de `part-data-view.util.ts`. As contagens saem da mesma lista
 * — nenhuma consulta a mais. Quando o depósito passa do teto, o termo mais longo da busca vai
 * também ao servidor, para achar o que ficou além do corte.
 *
 * Cadastrar peça e movimentar NÃO estão aqui: cada um tem view-model próprio, porque são
 * formulários e formulário morre junto com o diálogo que o abriu.
 */
export function usePartListModel(): PartListModel {
  /* "Agora" fica parado enquanto a tela está aberta: a peça não muda de card no meio da leitura. */
  const now = Date.now();
  /* A busca que vai ao servidor — só quando o depósito chegou cortado. Uma STORE, e não `$state`:
     esta versão do @tanstack/svelte-query recebe as opções como store. */
  const serverSearch = writable('');

  const list = mirrorStore(
    createQuery(
      derived(serverSearch, (search) => ({
        queryKey: [...PARTS_QUERY_KEY, 'list', { search }],
        queryFn: () =>
          partsApi.list({ search: search || undefined, page: 1, pageSize: MAX_PAGE_SIZE }),
        /* Trocar a busca do servidor não apaga a lista da tela enquanto a nova não chega. */
        placeholderData: keepPreviousData,
      })),
    ),
  );

  const items = () => list.current.data?.items ?? [];
  const dataView = useDataView(items, partDataViewConfig(now), {
    persist: { screen: 'infra-parts', fromUrl: partFiltersFromUrl },
    initialCardKey: partCardFromUrl(page.url.searchParams),
    onChange: (next) =>
      serverSearch.set(
        serverSearchOf({
          search: next.search,
          isTruncated: (list.current.data?.total ?? 0) > items().length,
          current: get(serverSearch),
        }),
      ),
  });

  return {
    /* `get` em vez de valor: o objeto é montado uma vez e a tela lê dele a cada mudança. */
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return {
        parts: rows,
        visibleParts: visibleRows,
        total: list.current.data?.total ?? 0,
        fetched: items().length,
        shelfUnits: shelfUnitsOf(rows),
        view,
      };
    },
    get state() {
      return {
        ...dataViewListStateOf({
          query: list.current,
          filteredCount: dataView.data.rows.length,
          hasFilter: dataView.state.hasFilter,
        }),
        error: readError(list.current.error),
      };
    },
    actions: {
      ...dataView.actions,
      onRetry: () => void list.current.refetch(),
    },
  };
}
