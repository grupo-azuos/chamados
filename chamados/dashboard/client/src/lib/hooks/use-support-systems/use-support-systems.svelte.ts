import { createQuery } from '@tanstack/svelte-query';
import { type SupportSystem } from '@template/shared/schemas/project-map.schema';
import { writable } from 'svelte/store';

import { goto } from '$app/navigation';
import { readError } from '$lib/api/http-client';
import { softwareProjectsApi } from '$lib/api/software-projects.api';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';

import { supportSystemDataViewConfig } from './support-system-data-view.util';

/** O que a barra, os cards e os indicadores estão mostrando (o `useDataView`). */
export type SupportSystemsView = Omit<DataViewData<SupportSystem>, 'rows' | 'visibleRows'>;

/**
 * O MODEL DO ANDAMENTO DOS SISTEMAS na Central — na TELA DE DADOS do grupo (skill `ui-standards`):
 * a lista vem inteira, e a busca avançada, o último movimento, os cards e os indicadores valem aqui
 * (`useDataView`, `support-system-data-view.util.ts`). O card abre o mapa do sistema.
 */
export type SupportSystemsModel = {
  data: {
    systems: SupportSystem[];
    visibleSystems: SupportSystem[];
    total: number;
    view: SupportSystemsView;
  };
  state: DataViewListState & { error: string | null };
  actions: DataViewActions & { onOpen: (id: number) => void; onRetry: () => void };
};

export function useSupportSystemsModel(): SupportSystemsModel {
  const list = mirrorStore(
    createQuery(
      writable({
        queryKey: ['support', 'systems'],
        queryFn: () => softwareProjectsApi.supportList(),
      }),
    ),
  );
  const items = (): SupportSystem[] => list.current.data ?? [];
  const dataView = useDataView(items, supportSystemDataViewConfig(Date.now()));

  return {
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return { systems: rows, visibleSystems: visibleRows, total: items().length, view };
    },
    get state() {
      return {
        ...dataViewListStateOf({
          query: {
            isPending: list.current.isPending,
            isSuccess: list.current.isSuccess,
            isRefetching: list.current.isRefetching,
            data: { items: items(), total: items().length },
          },
          filteredCount: dataView.data.rows.length,
          hasFilter: dataView.state.hasFilter,
        }),
        error: list.current.error ? readError(list.current.error) : null,
      };
    },
    actions: {
      ...dataView.actions,
      onOpen: (id) => void goto(`/support/systems/${id}`),
      onRetry: () => void list.current.refetch(),
    },
  };
}
