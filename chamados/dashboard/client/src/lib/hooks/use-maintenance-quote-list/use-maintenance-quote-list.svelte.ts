import {
  createMutation,
  createQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/svelte-query';
import { type MaintenanceQuote } from '@template/shared/schemas/maintenance-quote.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { derived, get, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { maintenanceQuotesApi } from '$lib/api/maintenance-quotes.api';
import {
  type BoardDrillBanner,
  useBoardDrillModel,
} from '$lib/hooks/use-board-drill/use-board-drill.svelte';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  serverSearchOf,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { MAINTENANCE_DASHBOARD_QUERY_KEY } from '$lib/hooks/use-inventory-movement-form/use-inventory-movement-form.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { contextPath } from '$lib/navigation/navigation';
import { distinctPeople, distinctValues } from '$lib/utils/data-view-filter.util';

import { quoteAuthorOf, quoteDataViewConfig } from './quote-data-view.util';

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type MaintenanceQuoteListView = Omit<DataViewData<MaintenanceQuote>, 'rows' | 'visibleRows'>;

export type MaintenanceQuoteListModel = {
  data: {
    /** Os que passaram na busca, nos filtros, no card e nos indicadores. */
    quotes: MaintenanceQuote[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleQuotes: MaintenanceQuote[];
    /** Quanto somam os orçamentos que passaram nos recortes, em centavos. */
    amountCents: number;
    /** As empresas e quem mexeu nos orçamentos: as opções dos filtros. */
    suppliers: string[];
    authors: { id: string; name: string; photo: null }[];
    view: MaintenanceQuoteListView;
    /** O orçamento que está esperando confirmação de exclusão — nulo quando não há. */
    deleting: MaintenanceQuote | null;
    /** A faixa do recorte do Painel, quando a lista veio de um clique num bloco. */
    drillBanner: BoardDrillBanner | null;
  };
  state: DataViewListState & {
    isDeleting: boolean;
    error: string | null;
    deleteError: string | null;
  };
  actions: DataViewActions & {
    onClearDrill: () => void;
    onBackToBoard: () => void;
    onRetry: () => void;
    onAskDelete: (quote: MaintenanceQuote) => void;
    onCancelDelete: () => void;
    onConfirmDelete: () => void;
  };
};

export const MAINTENANCE_QUOTES_QUERY_KEY = ['maintenance-quotes'] as const;

/**
 * Estado, consultas e handlers dos orçamentos da Manutenção. ZERO marcação — a view recebe
 * tudo por props e não sabe de onde o dado veio (CONTRIBUTING §3).
 *
 * TELA DE DADOS (skill `ui-standards`): a lista vem inteira da API (até `MAX_PAGE_SIZE`, com o
 * recorte do Painel aplicado no servidor), e a busca avançada, o tipo, os filtros do painel, os
 * cards e os indicadores valem aqui (`useDataView`, `quote-data-view.util.ts`). Quando a lista
 * chega cortada, o termo mais longo da busca vai também ao servidor.
 *
 * Guardar e alterar NÃO estão aqui: o formulário tem view-model próprio, porque formulário
 * morre junto com o diálogo que o abriu. A EXCLUSÃO está, porque ela nasce na lista.
 */
export function useMaintenanceQuoteListModel(): MaintenanceQuoteListModel {
  const queryClient = useQueryClient();

  /* "Agora" fica parado enquanto a tela está aberta: o orçamento não muda de recorte no meio da
     leitura. */
  const now = Date.now();
  /* A busca que vai ao servidor — só quando a lista chegou cortada. */
  const serverSearch = writable('');

  /* O recorte de um clique no Painel (`?drill=`): soma ao filtro da lista. */
  const drill = useBoardDrillModel({
    module: 'manutencao',
    path: contextPath('manutencao', '/quotes'),
  });

  let deleting = $state<MaintenanceQuote | null>(null);
  let deleteError = $state<string | null>(null);

  const list = mirrorStore(
    createQuery(
      derived([serverSearch, drill.store], ([search, currentDrill]) => ({
        queryKey: [
          ...MAINTENANCE_QUOTES_QUERY_KEY,
          'list',
          { search: search || undefined, drill: currentDrill ?? undefined },
        ],
        queryFn: () =>
          maintenanceQuotesApi.list({
            drill: currentDrill ?? undefined,
            search: search || undefined,
            page: 1,
            pageSize: MAX_PAGE_SIZE,
          }),
        placeholderData: keepPreviousData,
      })),
    ),
  );

  const remove = mirrorStore(
    createMutation(
      writable({
        mutationFn: (id: number) => maintenanceQuotesApi.remove(id),
        onSuccess: () => {
          deleting = null;
          deleteError = null;
          void queryClient.invalidateQueries({ queryKey: MAINTENANCE_QUOTES_QUERY_KEY });
          void queryClient.invalidateQueries({ queryKey: MAINTENANCE_DASHBOARD_QUERY_KEY });
        },
        /* A falha fica NA TELA, com o motivo, até a pessoa resolver (CONTRIBUTING §15): o
           diálogo não fecha sozinho fingindo que excluiu. */
        onError: (error: unknown) => {
          deleteError = readError(error);
        },
      }),
    ),
  );

  const items = () => list.current.data?.items ?? [];
  const dataView = useDataView(items, quoteDataViewConfig(now), {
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
        quotes: rows,
        visibleQuotes: visibleRows,
        amountCents: rows.reduce((sum, quote) => sum + quote.amountCents, 0),
        suppliers: distinctValues(items().map((quote) => quote.supplier)),
        authors: distinctPeople(items().map((quote) => ({ name: quoteAuthorOf(quote) }))),
        view,
        deleting,
        drillBanner: drill.banner,
      };
    },
    get state() {
      return {
        ...dataViewListStateOf({
          query: list.current,
          filteredCount: dataView.data.rows.length,
          /* Com recorte do Painel, a lista vazia é "nada casou", e não "não há orçamentos". */
          hasFilter: dataView.state.hasFilter || drill.drill !== null,
        }),
        isDeleting: remove.current.isPending,
        error: readError(list.current.error),
        deleteError,
      };
    },
    actions: {
      ...dataView.actions,
      onClearDrill: drill.onClear,
      onBackToBoard: drill.onBack,
      onRetry: () => {
        void list.current.refetch();
      },
      onAskDelete: (quote) => {
        deleting = quote;
        deleteError = null;
      },
      onCancelDelete: () => {
        deleting = null;
        deleteError = null;
      },
      /* `mutate`, e não `await mutateAsync`: quem cuida do erro é o `onError` acima. */
      onConfirmDelete: () => {
        if (!deleting) return;

        remove.current.mutate(deleting.id);
      },
    },
  };
}
