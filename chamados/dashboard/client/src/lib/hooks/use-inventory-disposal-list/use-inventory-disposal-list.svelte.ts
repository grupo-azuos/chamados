import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import {
  DISPOSAL_REASONS,
  type DisposalReason,
} from '@template/shared/domain/inventory-stock.util';
import { type InventoryMovement } from '@template/shared/schemas/inventory-movement.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { derived, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { personDisplayNameOf } from '$lib/hooks/use-people-directory/people-directory.svelte';
import { inventoryItemsApi } from '$lib/api/inventory-items.api';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { INVENTORY_QUERY_KEY } from '$lib/hooks/use-inventory-list/use-inventory-list.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { distinctPeople, distinctValues } from '$lib/utils/data-view-filter.util';

import {
  disposedUnitsOf,
  inventoryDisposalDataViewConfig,
} from './inventory-disposal-data-view.util';

/** O motivo escolhido, só quando é um motivo de verdade — o resto não vai ao servidor. */
function reasonOf(value: string): DisposalReason | undefined {
  return (DISPOSAL_REASONS as readonly string[]).includes(value)
    ? (value as DisposalReason)
    : undefined;
}

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type InventoryDisposalListView = Omit<
  DataViewData<InventoryMovement>,
  'rows' | 'visibleRows'
>;

export type InventoryDisposalListModel = {
  data: {
    /** Os que passaram na busca, no motivo, nos filtros, no card e nos indicadores. */
    disposals: InventoryMovement[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleDisposals: InventoryMovement[];
    /** Quantas UNIDADES somam os descartes à vista — a soma das quantidades, não das linhas. */
    units: number;
    /** Os produtos e quem registrou: as opções dos filtros. */
    items: string[];
    authors: { id: string; name: string; photo: null }[];
    view: InventoryDisposalListView;
  };
  state: DataViewListState & { error: string | null };
  actions: DataViewActions & { onRetry: () => void };
};

/**
 * Estado, consulta e handlers do DESCARTE da Manutenção: o que saiu de uso, e por quê.
 *
 * Descarte é um movimento do depósito com um motivo a mais — por isso a lista vem do mesmo
 * extrato, filtrado pelo tipo, e mora debaixo da mesma chave de consulta do inventário:
 * registrar um descarte muda o saldo do produto, e as três telas recarregam juntas.
 *
 * TELA DE DADOS (skill `ui-standards`): os descartes vêm da API (até `MAX_PAGE_SIZE`), e a busca,
 * os filtros do painel, os cards e os indicadores valem aqui (`useDataView`). O MOTIVO, em
 * destaque, vai também ao servidor (como já ia): com ele, o descarte antigo além do corte aparece.
 *
 * Registrar NÃO está aqui: o formulário tem view-model próprio
 * (`use-inventory-movement-form`), porque morre com o diálogo que o abriu.
 */
export function useInventoryDisposalListModel(): InventoryDisposalListModel {
  /* "Agora" fica parado enquanto a tela está aberta: o descarte não muda de card no meio da leitura. */
  const now = Date.now();
  /* O motivo que vai ao servidor. Uma STORE: esta versão do @tanstack/svelte-query recebe as
     opções como store, e mudar de motivo refaz a busca. */
  const serverReason = writable('');

  const list = mirrorStore(
    createQuery(
      derived(serverReason, (reason) => ({
        queryKey: [...INVENTORY_QUERY_KEY, 'movements', 'disposal', reason],
        queryFn: () =>
          inventoryItemsApi.movements({
            type: 'disposal',
            reason: reasonOf(reason),
            page: 1,
            pageSize: MAX_PAGE_SIZE,
          }),
        placeholderData: keepPreviousData,
      })),
    ),
  );

  const loaded = () => list.current.data?.items ?? [];
  const dataView = useDataView(loaded, inventoryDisposalDataViewConfig(now), {
    onChange: (next) => serverReason.set(next.featured),
  });

  return {
    /* `get` em vez de valor: o objeto é montado uma vez e a tela lê dele a cada mudança. */
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return {
        disposals: rows,
        visibleDisposals: visibleRows,
        units: disposedUnitsOf(rows),
        items: distinctValues(loaded().map((disposal) => disposal.itemName)),
        authors: distinctPeople(
          loaded().map((disposal) => ({
            id: disposal.createdBy,
            name: personDisplayNameOf({
              email: disposal.createdBy.includes('@') ? disposal.createdBy : null,
              name: disposal.createdBy,
            }),
          })),
        ),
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
