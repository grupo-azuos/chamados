import {
  createMutation,
  createQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/svelte-query';
import {
  type NetworkEvent,
  type NetworkSummary,
} from '@template/shared/schemas/network-event.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { derived, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { networkApi } from '$lib/api/network.api';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { distinctValues } from '$lib/utils/data-view-filter.util';

import { networkDataViewConfig } from './network-data-view.util';

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type NetworkListView = Omit<DataViewData<NetworkEvent>, 'rows' | 'visibleRows'>;

export type NetworkListModel = {
  data: {
    /** Os eventos do período que passaram na busca, nos filtros, no card e nos indicadores. */
    events: NetworkEvent[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleEvents: NetworkEvent[];
    /** Quantos eventos existem no período — pode ser mais do que os que vieram. */
    total: number;
    fetched: number;
    /** As medidas do período (tempo fora do ar, pior latência): as ressalvas dos cards. */
    summary: NetworkSummary | null;
    /** O período, em dias (7, 30 ou 90): vai ao servidor. */
    days: number;
    /** Os links e as origens dos eventos: as opções dos filtros. */
    links: string[];
    sources: string[];
    view: NetworkListView;
  };
  state: DataViewListState & {
    isSummaryLoading: boolean;
    isSaving: boolean;
    error: string | null;
    actionError: string | null;
  };
  actions: DataViewActions & {
    onPeriodChange: (days: number) => void;
    onRetry: () => void;
    onResolveChange: (event: NetworkEvent, isResolved: boolean) => void;
  };
};

/** O recorte padrão: o mês, como no painel. */
const DEFAULT_DAYS = 30;

export const NETWORK_QUERY_KEY = ['network'] as const;

/**
 * Os eventos de rede. ZERO marcação — a view recebe tudo por props (CONTRIBUTING §3).
 *
 * TELA DE DADOS (skill `ui-standards`): os eventos do PERÍODO vêm da API (até `MAX_PAGE_SIZE`), e
 * a busca, o tipo de aviso, os filtros do painel, os cards e os indicadores valem aqui
 * (`useDataView`, `network-data-view.util.ts`). O período continua indo ao servidor — ele decide
 * quais eventos existem para a tela —, e o resumo (tempo fora do ar, pior latência) acompanha só
 * ele: "quantas quedas houve no mês" não muda porque alguém procura um evento.
 *
 * Marcar como resolvido é a única escrita daqui, e ela não apaga nada: o evento continua no
 * histórico, porque "a internet caiu três vezes este mês" é uma pergunta que só o histórico
 * responde.
 */
export function useNetworkListModel(): NetworkListModel {
  const queryClient = useQueryClient();

  /* O período mora numa STORE: esta versão do @tanstack/svelte-query recebe as opções como store. */
  const daysStore = writable(DEFAULT_DAYS);
  const days = mirrorStore(daysStore);

  const list = mirrorStore(
    createQuery(
      derived(daysStore, (current) => ({
        queryKey: [...NETWORK_QUERY_KEY, 'list', { days: current }],
        queryFn: () => networkApi.list({ days: current, page: 1, pageSize: MAX_PAGE_SIZE }),
        placeholderData: keepPreviousData,
      })),
    ),
  );

  const summary = mirrorStore(
    createQuery(
      derived(daysStore, (current) => ({
        queryKey: [...NETWORK_QUERY_KEY, 'summary', current],
        queryFn: () => networkApi.summary(current),
      })),
    ),
  );

  const resolve = mirrorStore(
    createMutation({
      mutationFn: ({ id, isResolved }: { id: number; isResolved: boolean }) =>
        networkApi.resolve(id, isResolved),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: NETWORK_QUERY_KEY }),
    }),
  );

  const items = (): NetworkEvent[] => list.current.data?.items ?? [];
  const dataView = useDataView(items, networkDataViewConfig);

  return {
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return {
        events: rows,
        visibleEvents: visibleRows,
        total: list.current.data?.total ?? 0,
        fetched: items().length,
        summary: summary.current.data ?? null,
        days: days.current,
        links: distinctValues(items().map((event) => event.linkName)),
        sources: distinctValues(items().map((event) => event.source)),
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
        isSummaryLoading: summary.current.isPending,
        isSaving: resolve.current.isPending,
        error: readError(list.current.error),
        actionError: readError(resolve.current.error),
      };
    },
    actions: {
      ...dataView.actions,
      onPeriodChange: (next) => daysStore.set(next),
      onRetry: () => {
        void list.current.refetch();
        void summary.current.refetch();
      },
      onResolveChange: (event, isResolved) => resolve.current.mutate({ id: event.id, isResolved }),
    },
  };
}
