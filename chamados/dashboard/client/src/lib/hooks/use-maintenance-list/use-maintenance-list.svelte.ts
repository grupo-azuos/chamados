import {
  createMutation,
  createQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/svelte-query';
import { MAINTENANCE_TYPES, type MaintenanceType } from '@template/shared/domain/maintenance.util';
import {
  type Maintenance,
  type MaintenanceSchedule,
  type PreventiveDue,
} from '@template/shared/schemas/maintenance.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { derived, get, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { maintenancesApi } from '$lib/api/maintenances.api';
import {
  type BoardDrillBanner,
  useBoardDrillModel,
} from '$lib/hooks/use-board-drill/use-board-drill.svelte';
import { COMPUTERS_QUERY_KEY } from '$lib/hooks/use-computer-list/use-computer-list.svelte';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  serverSearchOf,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { allSchedulesQuery } from '$lib/hooks/use-maintenance-schedule/use-maintenance-schedule.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { contextPath } from '$lib/navigation/navigation';
import { distinctPeople, distinctValues } from '$lib/utils/data-view-filter.util';

import {
  maintenanceDataViewConfig,
  maintenancePerformersOf,
  maintenancePlaceOf,
} from './maintenance-data-view.util';

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type MaintenanceListView = Omit<DataViewData<Maintenance>, 'rows' | 'visibleRows'>;

export type MaintenanceListModel = {
  data: {
    /** Os registros que passaram na busca, nos filtros, no card e nos indicadores. */
    maintenances: Maintenance[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleMaintenances: Maintenance[];
    /** Quantos registros existem no servidor — pode ser mais do que os que vieram. */
    total: number;
    fetched: number;
    /** A situação da preventiva de cada máquina — não acompanha o filtro da lista. */
    preventive: PreventiveDue[];
    /** As manutenções agendadas, da data mais próxima à mais distante. */
    schedules: MaintenanceSchedule[];
    /** Os lugares e quem fez: as opções dos filtros. */
    places: string[];
    performers: { id: string; name: string; photo: null }[];
    view: MaintenanceListView;
    /** Qual registro está esperando confirmação de exclusão. */
    removing: Maintenance | null;
    /** A faixa do recorte do Painel, quando o histórico veio de um clique num bloco. */
    drillBanner: BoardDrillBanner | null;
  };
  state: DataViewListState & {
    isPreventiveLoading: boolean;
    isRemoving: boolean;
    error: string | null;
    /** A falha de uma AÇÃO (excluir), separada da falha de carregar a lista. */
    actionError: string | null;
  };
  actions: DataViewActions & {
    onRetry: () => void;
    onAskRemove: (maintenance: Maintenance) => void;
    onCancelRemove: () => void;
    onConfirmRemove: () => void;
    onClearDrill: () => void;
    onBackToBoard: () => void;
  };
};

export const MAINTENANCES_QUERY_KEY = ['maintenances'] as const;

/** O que vai ao servidor: a busca (só com a lista cortada) e o tipo, que ele já filtrava. */
type ServerScope = { search: string; type: string };

function typeOf(value: string): MaintenanceType | undefined {
  return (MAINTENANCE_TYPES as readonly string[]).includes(value)
    ? (value as MaintenanceType)
    : undefined;
}

/**
 * Estado, consultas e handlers do histórico de manutenção. ZERO marcação — a view recebe tudo por
 * props e não sabe de onde o dado veio (CONTRIBUTING §3).
 *
 * TELA DE DADOS (skill `ui-standards`): o histórico vem da API (até `MAX_PAGE_SIZE`, os mais
 * recentes, com o recorte do Painel), e a busca avançada, o lugar, os filtros do painel, os cards
 * e os indicadores valem aqui (`useDataView`, `maintenance-data-view.util.ts`). O TIPO escolhido
 * no painel vai também ao servidor (como já ia), e, com o histórico cortado, o termo mais longo
 * da busca também — é por eles que o registro antigo, além do corte, aparece.
 *
 * Registrar e corrigir NÃO estão aqui: o formulário tem view-model próprio
 * (`use-maintenance-form`), e a rota compõe os dois.
 */
export function useMaintenanceListModel(
  options: { computerId?: number } = {},
): MaintenanceListModel {
  const queryClient = useQueryClient();
  /* "Agora" fica parado enquanto a tela está aberta: o registro não muda de card no meio da leitura. */
  const now = Date.now();
  /* O recorte que vai ao servidor. Uma STORE: esta versão do @tanstack/svelte-query recebe as
     opções como store. */
  const serverScope = writable<ServerScope>({ search: '', type: '' });
  /* O recorte de um clique no Painel (`?drill=`): soma ao filtro do histórico. */
  const drill = useBoardDrillModel({ module: 'infra', path: contextPath('infra', '/maintenance') });

  const list = mirrorStore(
    createQuery(
      derived([serverScope, drill.store], ([scope, currentDrill]) => {
        const query = {
          drill: currentDrill ?? undefined,
          search: scope.search || undefined,
          type: typeOf(scope.type),
          computerId: options.computerId,
        };

        return {
          queryKey: [...MAINTENANCES_QUERY_KEY, 'list', query],
          queryFn: () => maintenancesApi.list({ ...query, page: 1, pageSize: MAX_PAGE_SIZE }),
          placeholderData: keepPreviousData,
        };
      }),
    ),
  );

  /* O quadro de preventivas NÃO recebe o filtro: "quais máquinas estão vencidas" é uma
     pergunta sobre o parque, e não sobre a busca. Ele sumir enquanto a pessoa procura um
     registro faria o atraso parecer resolvido. */
  const preventive = mirrorStore(
    createQuery(
      writable({
        queryKey: [...MAINTENANCES_QUERY_KEY, 'preventive'],
        queryFn: () => maintenancesApi.preventive(),
      }),
    ),
  );

  /* Os agendamentos, como o quadro: sobre o parque, não sobre a busca. */
  const schedules = mirrorStore(allSchedulesQuery());

  /* Qual registro está na pergunta de exclusão. É dado de tela, e morre com ela. */
  const removingStore = writable<Maintenance | null>(null);
  const removing = mirrorStore(removingStore);

  const remove = mirrorStore(
    createMutation({
      mutationFn: (id: number) => maintenancesApi.remove(id),
      onSuccess: async () => {
        removingStore.set(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: MAINTENANCES_QUERY_KEY }),
          queryClient.invalidateQueries({ queryKey: COMPUTERS_QUERY_KEY }),
        ]);
      },
    }),
  );

  const items = (): Maintenance[] => list.current.data?.items ?? [];
  const dataView = useDataView(items, maintenanceDataViewConfig(now), {
    onChange: (next) =>
      serverScope.set({
        search: serverSearchOf({
          search: next.search,
          isTruncated: (list.current.data?.total ?? 0) > items().length,
          current: get(serverScope).search,
        }),
        type: next.panel.type ?? '',
      }),
  });

  return {
    /* `get` em vez de valor: o objeto é montado uma vez e a tela lê dele a cada mudança. */
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return {
        maintenances: rows,
        visibleMaintenances: visibleRows,
        total: list.current.data?.total ?? 0,
        fetched: items().length,
        preventive: preventive.current.data ?? [],
        schedules: schedules.current.data ?? [],
        places: distinctValues(items().map(maintenancePlaceOf)),
        performers: distinctPeople(items().flatMap(maintenancePerformersOf)),
        view,
        removing: removing.current,
        drillBanner: drill.banner,
      };
    },
    get state() {
      return {
        ...dataViewListStateOf({
          query: list.current,
          filteredCount: dataView.data.rows.length,
          /* O recorte do Painel também é filtro: vazio com ele é "o recorte escondeu tudo". */
          hasFilter: dataView.state.hasFilter || drill.drill !== null,
        }),
        isPreventiveLoading: preventive.current.isPending,
        isRemoving: remove.current.isPending,
        error: readError(list.current.error),
        actionError: readError(remove.current.error),
      };
    },
    actions: {
      ...dataView.actions,
      onRetry: () => {
        void list.current.refetch();
        void preventive.current.refetch();
        void schedules.current.refetch();
      },
      onAskRemove: (maintenance) => removingStore.set(maintenance),
      onCancelRemove: () => removingStore.set(null),
      onConfirmRemove: () => {
        const target = removing.current;
        if (!target) return;

        remove.current.mutate(target.id);
      },
      onClearDrill: drill.onClear,
      onBackToBoard: drill.onBack,
    },
  };
}
