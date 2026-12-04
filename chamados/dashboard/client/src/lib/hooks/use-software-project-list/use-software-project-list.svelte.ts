import {
  createMutation,
  createQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/svelte-query';
import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { onDestroy } from 'svelte';
import { derived, get, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { type GithubSyncAllStatus, softwareProjectsApi } from '$lib/api/software-projects.api';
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

import { projectDataViewConfig } from './project-data-view.util';

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type SoftwareProjectListView = Omit<DataViewData<SoftwareProject>, 'rows' | 'visibleRows'>;

export type SoftwareProjectListModel = {
  data: {
    /** Os sistemas que passaram na busca, nos filtros, no card e nos indicadores. */
    items: SoftwareProject[];
    statuses: string[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleItems: SoftwareProject[];
    /** Quem responde por algum sistema: as pessoas do filtro. */
    responsibles: { id: string; name: string; photo: null }[];
    /** O estado da tela de dados (busca, filtros, card, selos, página). */
    listView: SoftwareProjectListView;
    deleting: SoftwareProject | null;
    /** A faixa do recorte do Painel, quando a lista veio de um clique num bloco. */
    drillBanner: BoardDrillBanner | null;
  };
  state: DataViewListState & {
    isDeleting: boolean;
    isSyncing: boolean;
    isSyncingAll: boolean;
    error: string | null;
    deleteError: string | null;
    syncMessage: string | null;
    syncError: string | null;
  };
  actions: DataViewActions & {
    onClearDrill: () => void;
    onBackToBoard: () => void;
    onRetry: () => void;
    onAskDelete: (item: SoftwareProject) => void;
    onCancelDelete: () => void;
    onConfirmDelete: () => void;
    onSyncGithub: (id: number) => void;
    onSyncAllGithub: () => void;
  };
};

export const SOFTWARE_PROJECTS_QUERY_KEY = ['software-projects'] as const;

/* De quanto em quanto tempo a tela pergunta se o "Sincronizar todos" acabou. */
export const SYNC_ALL_POLL_MS = 3000;
export const SYNC_ALL_STARTED =
  'Sincronizando todos os sistemas com o GitHub. Leva alguns minutos — pode continuar usando a tela.';

/**
 * Estado, consultas e handlers dos Sistemas e Projetos. ZERO marcação (CONTRIBUTING §3).
 *
 * TELA DE DADOS (skill `ui-standards`): a lista vem inteira da API (até `MAX_PAGE_SIZE`, com o
 * recorte do Painel), e a busca avançada, o responsável, o filtro do painel, os cards e os
 * indicadores valem aqui (`useDataView`, `project-data-view.util.ts`). Com a lista cortada, o termo
 * mais longo da busca vai também ao servidor.
 */
export function useSoftwareProjectListModel(): SoftwareProjectListModel {
  const queryClient = useQueryClient();
  /* "Agora" fica parado enquanto a tela está aberta. */
  const now = Date.now();
  /* A busca que vai ao servidor — só quando a lista chegou cortada. */
  const serverSearch = writable('');
  const deleting = writable<SoftwareProject | null>(null);
  const syncMessage = writable<string | null>(null);
  /* O "Sincronizar todos" responde na hora e segue no servidor: a tela acompanha até acabar. */
  const syncAllWatching = writable(false);
  const syncAllError = writable<string | null>(null);
  let isDestroyed = false;
  onDestroy(() => (isDestroyed = true));

  /* O recorte de um clique no Painel (`?drill=`): soma ao filtro da lista. */
  const drill = useBoardDrillModel({
    module: 'sistema',
    path: contextPath('sistema', '/projects'),
  });

  const queryParams = derived([serverSearch, drill.store], ([$search, $drill]) => ({
    drill: $drill ?? undefined,
    page: 1,
    pageSize: MAX_PAGE_SIZE,
    search: $search || undefined,
  }));

  const query = mirrorStore(
    createQuery(
      derived(queryParams, ($params) => ({
        queryKey: [...SOFTWARE_PROJECTS_QUERY_KEY, $params],
        queryFn: () => softwareProjectsApi.list($params),
        placeholderData: keepPreviousData,
      })),
    ),
  );

  const loaded = (): SoftwareProject[] => query.current.data?.items ?? [];
  const dataView = useDataView(loaded, projectDataViewConfig(now), {
    onChange: (next) =>
      serverSearch.set(
        serverSearchOf({
          search: next.search,
          isTruncated: (query.current.data?.total ?? 0) > loaded().length,
          current: get(serverSearch),
        }),
      ),
  });

  const deleteMutation = mirrorStore(
    createMutation({
      mutationFn: (id: number) => softwareProjectsApi.remove(id),
      onSuccess: () => {
        deleting.set(null);
        void queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY });
      },
    }),
  );

  const syncMutation = mirrorStore(
    createMutation({
      mutationFn: (id: number) => softwareProjectsApi.syncGithub(id),
      onSuccess: (data) => {
        syncMessage.set(data.message);
        setTimeout(() => syncMessage.set(null), 5000);
        void queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY });
        void queryClient.invalidateQueries({ queryKey: ['software-timeline'] });
        void queryClient.invalidateQueries({ queryKey: ['software-dashboard'] });
      },
    }),
  );

  const nextSyncAllStatus = async (): Promise<GithubSyncAllStatus> => {
    await new Promise((resolve) => setTimeout(resolve, SYNC_ALL_POLL_MS));
    return softwareProjectsApi.syncAllGithubStatus();
  };

  const finishSyncAll = (status: GithubSyncAllStatus) => {
    if (status.error) {
      syncMessage.set(null);
      syncAllError.set(status.error);
      return;
    }
    syncMessage.set(status.result?.message ?? null);
    setTimeout(() => syncMessage.set(null), 8000);
    void queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ['software-timeline'] });
    void queryClient.invalidateQueries({ queryKey: ['software-dashboard'] });
  };

  const watchSyncAll = async () => {
    syncAllWatching.set(true);
    try {
      let status = await nextSyncAllStatus();
      while (status.isRunning && !isDestroyed) status = await nextSyncAllStatus();
      if (!isDestroyed) finishSyncAll(status);
    } catch (error) {
      syncMessage.set(null);
      syncAllError.set(readError(error));
    } finally {
      syncAllWatching.set(false);
    }
  };

  /* Sincronizar todos: dispara, avisa que começou e acompanha até o resumo chegar. */
  const syncAllMutation = mirrorStore(
    createMutation({
      mutationFn: () => softwareProjectsApi.syncAllGithub(),
      onSuccess: () => {
        syncMessage.set(SYNC_ALL_STARTED);
        void watchSyncAll();
      },
    }),
  );

  const deletingStore = mirrorStore(deleting);
  const syncMessageStore = mirrorStore(syncMessage);
  const syncAllWatchingStore = mirrorStore(syncAllWatching);
  const syncAllErrorStore = mirrorStore(syncAllError);
  const isSyncingAll = () => syncAllMutation.current.isPending || syncAllWatchingStore.current;

  return {
    get data() {
      const { rows, visibleRows, ...listView } = dataView.data;

      return {
        items: rows,
        statuses: distinctValues(loaded().map((project) => project.status)),
        visibleItems: visibleRows,
        responsibles: distinctPeople(
          loaded().map((project) => ({ id: project.responsibleId, name: project.responsibleName })),
        ),
        listView,
        deleting: deletingStore.current,
        drillBanner: drill.banner,
      };
    },
    get state() {
      return {
        ...dataViewListStateOf({
          query: query.current,
          filteredCount: dataView.data.rows.length,
          /* Com recorte do Painel, a lista vazia é "nada casou", e não "não há sistemas". */
          hasFilter: dataView.state.hasFilter || drill.drill !== null,
        }),
        isDeleting: deleteMutation.current.isPending,
        isSyncing: syncMutation.current.isPending,
        isSyncingAll: isSyncingAll(),
        error: readError(query.current.error),
        deleteError: readError(deleteMutation.current.error),
        syncMessage: syncMessageStore.current,
        syncError:
          readError(syncMutation.current.error) ??
          readError(syncAllMutation.current.error) ??
          syncAllErrorStore.current,
      };
    },
    actions: {
      ...dataView.actions,
      onClearDrill: drill.onClear,
      onBackToBoard: drill.onBack,
      onRetry: () => void query.current.refetch(),
      onAskDelete: (item) => {
        deleteMutation.current.reset();
        deleting.set(item);
      },
      onCancelDelete: () => {
        if (!deleteMutation.current.isPending) deleting.set(null);
      },
      onConfirmDelete: () => {
        const item = deletingStore.current;
        if (item && !deleteMutation.current.isPending) void deleteMutation.current.mutate(item.id);
      },
      onSyncGithub: (id) => {
        if (syncMutation.current.isPending) return;
        syncMessage.set(null);
        syncMutation.current.mutate(id);
      },
      onSyncAllGithub: () => {
        if (isSyncingAll()) return;
        syncMessage.set(null);
        syncAllError.set(null);
        syncAllMutation.current.mutate();
      },
    },
  };
}
