import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { derived, get, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { inventoryItemsApi } from '$lib/api/inventory-items.api';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  serverSearchOf,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { INVENTORY_QUERY_KEY } from '$lib/hooks/use-inventory-list/use-inventory-list.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { groupStock, type StockGroup } from '$lib/utils/inventory-stock-group.util';

import { stockDataViewConfig } from './stock-data-view.util';

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type InventoryStockView = Omit<DataViewData<StockGroup>, 'rows' | 'visibleRows'>;

export type InventoryStockModel = {
  data: {
    /** Os produtos do depósito, um por NOME (sem diferença de maiúscula), já recortados. */
    groups: StockGroup[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleGroups: StockGroup[];
    view: InventoryStockView;
  };
  state: DataViewListState & { error: string | null };
  actions: DataViewActions & { onRetry: () => void };
};

/**
 * Estado, consulta e handlers do DEPÓSITO da Manutenção: os mesmos produtos do inventário, lidos
 * pelo que importa aqui — quanto há de cada um.
 *
 * TELA DE DADOS (skill `ui-standards`): a lista vem inteira (até `MAX_PAGE_SIZE`), é agrupada pelo
 * nome AQUI, e a busca avançada, a categoria, a medida, os cards e os indicadores valem sobre os
 * GRUPOS (`useDataView`) — "Sem estoque" é o grupo que somou zero; filtrar no SQL por cadastro
 * esconderia a cadeira zerada de um nome que ainda tem estoque em outro cadastro. Quando a lista
 * chega cortada, o termo mais longo da busca vai também ao servidor.
 *
 * Usa a MESMA chave de consulta do inventário de propósito: é a mesma lista, e registrar uma
 * entrada precisa atualizar as duas telas. Movimentar NÃO está aqui: o formulário tem view-model
 * próprio (`use-inventory-movement-form`), porque morre com o diálogo que o abriu.
 */
export function useInventoryStockModel(): InventoryStockModel {
  /* A busca que vai ao servidor — só quando a lista chegou cortada. */
  const serverSearch = writable('');

  const list = mirrorStore(
    createQuery(
      derived(serverSearch, (search) => ({
        queryKey: [...INVENTORY_QUERY_KEY, 'list', { search: search || undefined }],
        queryFn: () =>
          inventoryItemsApi.list({ search: search || undefined, page: 1, pageSize: MAX_PAGE_SIZE }),
        placeholderData: keepPreviousData,
      })),
    ),
  );

  const groups = $derived(groupStock(list.current.data?.items ?? []));
  const dataView = useDataView(() => groups, stockDataViewConfig, {
    persist: { screen: 'maintenance-stock' },
    onChange: (next) =>
      serverSearch.set(
        serverSearchOf({
          search: next.search,
          isTruncated: (list.current.data?.total ?? 0) > (list.current.data?.items.length ?? 0),
          current: get(serverSearch),
        }),
      ),
  });

  return {
    /* `get` em vez de valor: o objeto é montado uma vez e a tela lê dele a cada mudança. */
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return { groups: rows, visibleGroups: visibleRows, view };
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
