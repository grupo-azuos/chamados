import { goto } from '$app/navigation';
import {
  createMutation,
  createQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/svelte-query';
import { type Computer } from '@template/shared/schemas/computer.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { derived, get, writable } from 'svelte/store';

import { computersApi } from '$lib/api/computers.api';
import { readError } from '$lib/api/http-client';
import { COMPUTERS_QUERY_KEY } from '$lib/hooks/use-computer-list/use-computer-list.svelte';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  serverSearchOf,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { computerDepartmentLabel } from '$lib/utils/computer-place.util';
import { distinctPeople, distinctValues } from '$lib/utils/data-view-filter.util';

import { disposalDataViewConfig } from './disposal-data-view.util';

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type DisposalListView = Omit<DataViewData<Computer>, 'rows' | 'visibleRows'>;

export type DisposalListModel = {
  data: {
    /** As máquinas que passaram na busca, nos filtros, no card e nos indicadores. */
    computers: Computer[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleComputers: Computer[];
    /** Os departamentos e os responsáveis das máquinas: as opções dos filtros. */
    departments: string[];
    responsibles: { id: string; name: string; photo: null }[];
    view: DisposalListView;
    /** Qual máquina está esperando a confirmação de voltar ao inventário. */
    restoring: Computer | null;
  };
  state: DataViewListState & {
    isRestoring: boolean;
    error: string | null;
    actionError: string | null;
  };
  actions: DataViewActions & {
    onRetry: () => void;
    onOpenMachine: (computer: Computer) => void;
    onAskRestore: (computer: Computer) => void;
    onCancelRestore: () => void;
    onConfirmRestore: () => void;
  };
};

/**
 * A lista do que saiu de uso. ZERO marcação — a view recebe tudo por props (CONTRIBUTING §3).
 *
 * TELA DE DADOS (skill `ui-standards`): as máquinas descartadas vêm inteiras da API (até
 * `MAX_PAGE_SIZE`), e a busca avançada, o departamento, os filtros do painel, os cards e os
 * indicadores valem aqui (`useDataView`, `disposal-data-view.util.ts`). Quando a lista chega
 * cortada, o termo mais longo da busca vai também ao servidor.
 *
 * Descartar acontece na FICHA da máquina, não aqui: é lá que a pessoa está olhando quando
 * decide. Esta tela é o histórico, e a única escrita dela é desfazer — devolver ao inventário.
 */
export function useDisposalListModel(): DisposalListModel {
  const queryClient = useQueryClient();
  /* "Agora" fica parado enquanto a tela está aberta: a máquina não muda de card no meio da leitura. */
  const now = Date.now();
  /* A busca que vai ao servidor — só quando a lista chegou cortada. */
  const serverSearch = writable('');

  const list = mirrorStore(
    createQuery(
      derived(serverSearch, (search) => ({
        queryKey: [...COMPUTERS_QUERY_KEY, 'disposed', { search: search || undefined }],
        queryFn: () =>
          computersApi.list({
            onlyDisposed: true,
            search: search || undefined,
            page: 1,
            pageSize: MAX_PAGE_SIZE,
          }),
        placeholderData: keepPreviousData,
      })),
    ),
  );

  const restoringStore = writable<Computer | null>(null);
  const restoring = mirrorStore(restoringStore);

  const restore = mirrorStore(
    createMutation({
      mutationFn: (id: number) => computersApi.restore(id),
      onSuccess: async () => {
        restoringStore.set(null);
        /* A máquina volta para o inventário: as duas listas mudam, e o painel também. */
        await queryClient.invalidateQueries({ queryKey: COMPUTERS_QUERY_KEY });
      },
    }),
  );

  const items = (): Computer[] => list.current.data?.items ?? [];
  const dataView = useDataView(items, disposalDataViewConfig(now), {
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
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return {
        computers: rows,
        visibleComputers: visibleRows,
        departments: distinctValues(items().map(computerDepartmentLabel)),
        responsibles: distinctPeople(
          items().map((computer) => ({
            id: computer.responsibleId,
            name: computer.responsibleName,
          })),
        ),
        view,
        restoring: restoring.current,
      };
    },
    get state() {
      return {
        ...dataViewListStateOf({
          query: list.current,
          filteredCount: dataView.data.rows.length,
          hasFilter: dataView.state.hasFilter,
        }),
        isRestoring: restore.current.isPending,
        error: readError(list.current.error),
        actionError: readError(restore.current.error),
      };
    },
    actions: {
      ...dataView.actions,
      onRetry: () => void list.current.refetch(),
      onOpenMachine: (computer) => void goto(`/infra/computers/${computer.id}`),
      onAskRestore: (computer) => restoringStore.set(computer),
      onCancelRestore: () => restoringStore.set(null),
      onConfirmRestore: () => {
        const target = restoring.current;
        if (!target) return;

        restore.current.mutate(target.id);
      },
    },
  };
}
