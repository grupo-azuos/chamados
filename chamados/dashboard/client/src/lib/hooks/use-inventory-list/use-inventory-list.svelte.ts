import {
  createMutation,
  createQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/svelte-query';
import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { derived, get, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { inventoryItemsApi } from '$lib/api/inventory-items.api';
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
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { contextPath } from '$lib/navigation/navigation';
import { distinctPeople, distinctValues } from '$lib/utils/data-view-filter.util';

import { inventoryDataViewConfig } from './inventory-data-view.util';

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type InventoryListView = Omit<DataViewData<InventoryItem>, 'rows' | 'visibleRows'>;

export type InventoryListModel = {
  data: {
    /** Os que passaram na busca, nos filtros, no card e nos indicadores. */
    items: InventoryItem[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleItems: InventoryItem[];
    /** Quem é responsável por algum produto: as pessoas do filtro. */
    people: { id: string; name: string; photo: null }[];
    /** Os setores dos produtos: as opções do filtro. */
    departments: string[];
    view: InventoryListView;
    /** O produto que está esperando confirmação de exclusão — nulo quando não há. */
    deleting: InventoryItem | null;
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
    onAskDelete: (item: InventoryItem) => void;
    onCancelDelete: () => void;
    onConfirmDelete: () => void;
  };
};

export const INVENTORY_QUERY_KEY = ['inventory-items'] as const;

/**
 * Estado, consultas e handlers do inventário da Manutenção. ZERO marcação — a view recebe
 * tudo por props e não sabe de onde o dado veio (CONTRIBUTING §3).
 *
 * TELA DE DADOS (skill `ui-standards`): a lista vem inteira da API (até `MAX_PAGE_SIZE`, com o
 * recorte do Painel aplicado no servidor), e a busca avançada, a categoria, os filtros do painel,
 * os cards e os indicadores valem aqui (`useDataView`, `inventory-data-view.util.ts`). Quando a
 * lista chega cortada, o termo mais longo da busca vai também ao servidor.
 *
 * Cadastrar e alterar NÃO estão aqui: o formulário tem view-model próprio, porque formulário
 * morre junto com o diálogo que o abriu. A EXCLUSÃO está, porque ela nasce na lista — e por
 * isso o produto que espera confirmação também mora aqui.
 */
export function useInventoryListModel(): InventoryListModel {
  const queryClient = useQueryClient();

  /* "Agora" fica parado enquanto a tela está aberta: o produto não muda de card no meio da leitura. */
  const now = Date.now();
  /* A busca que vai ao servidor — só quando a lista chegou cortada. Uma STORE: esta versão do
     @tanstack/svelte-query recebe as opções como store. */
  const serverSearch = writable('');

  /* O recorte de um clique no Painel (`?drill=`): soma ao filtro da lista. */
  const drill = useBoardDrillModel({
    module: 'manutencao',
    path: contextPath('manutencao', '/inventory'),
  });

  let deleting = $state<InventoryItem | null>(null);
  let deleteError = $state<string | null>(null);

  const list = mirrorStore(
    createQuery(
      derived([serverSearch, drill.store], ([search, currentDrill]) => ({
        queryKey: [
          ...INVENTORY_QUERY_KEY,
          'list',
          { search: search || undefined, drill: currentDrill ?? undefined },
        ],
        queryFn: () =>
          inventoryItemsApi.list({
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
        mutationFn: (id: number) => inventoryItemsApi.remove(id),
        onSuccess: () => {
          deleting = null;
          deleteError = null;
          void queryClient.invalidateQueries({ queryKey: INVENTORY_QUERY_KEY });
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
  const dataView = useDataView(items, inventoryDataViewConfig(now), {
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
        items: rows,
        visibleItems: visibleRows,
        people: distinctPeople(items().map((item) => ({ id: item.userId, name: item.userName }))),
        departments: distinctValues(items().map((item) => item.department)),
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
          /* Com recorte do Painel, a lista vazia é "nada casou", e não "não há produtos". */
          hasFilter: dataView.state.hasFilter || drill.drill !== null,
        }),
        error: readError(list.current.error),
        isDeleting: remove.current.isPending,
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
      onAskDelete: (item) => {
        deleting = item;
        deleteError = null;
      },
      onCancelDelete: () => {
        deleting = null;
        deleteError = null;
      },
      /* `mutate`, e não `await mutateAsync`: quem cuida do erro é o `onError` acima, e um
         `await` aqui exigiria try/catch em quem chama só para não derrubar a tela. */
      onConfirmDelete: () => {
        if (!deleting) return;

        remove.current.mutate(deleting.id);
      },
    },
  };
}

/** Um produto do Inventário pelo id, para abrir em modo somente leitura sobre outra tela. */
export function useInventoryItemByIdModel(id: number): {
  readonly item: InventoryItem | null;
  readonly isLoading: boolean;
  readonly error: string | null;
} {
  const query = mirrorStore(
    createQuery(
      writable({
        queryKey: [...INVENTORY_QUERY_KEY, 'detail', id],
        queryFn: () => inventoryItemsApi.findById(id),
        notifyOnChangeProps: 'all' as const,
      }),
    ),
  );

  return {
    get item() {
      return query.current.data ?? null;
    },
    get isLoading() {
      return query.current.isPending;
    },
    get error() {
      return query.current.error ? readError(query.current.error) : null;
    },
  };
}
