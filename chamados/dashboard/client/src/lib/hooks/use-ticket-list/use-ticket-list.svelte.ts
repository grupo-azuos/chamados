import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import { type DepartmentChoice } from '@template/shared/domain/department.util';
import { type BoardDrill } from '@template/shared/schemas/board-drill.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { type ReportFormat } from '@template/shared/schemas/report.schema';
import {
  TICKET_UNASSIGNED_FILTER,
  type Ticket,
  type TicketAssigneeOption,
} from '@template/shared/schemas/ticket.schema';
import { derived, get, writable } from 'svelte/store';

import { replaceState } from '$app/navigation';
import { page as currentPage } from '$app/state';
import { readError } from '$lib/api/http-client';
import { softwareProjectsApi } from '$lib/api/software-projects.api';
import { ticketsApi, type TicketDashboard } from '$lib/api/tickets.api';
import { type AreaContext } from '$lib/hooks/use-area-context/use-area-context.svelte';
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
import { useDepartmentOptionsModel } from '$lib/hooks/use-department-options/use-department-options.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { persistedFilterStore } from '$lib/hooks/use-persisted-filters/use-persisted-filters.svelte';
import { contextPath } from '$lib/navigation/navigation';
import { triggerBrowserDownload } from '$lib/utils/download-file.util';
import { fieldParser, oneOf, urlParser, type FieldGuards } from '$lib/utils/filter-fields.util';

import {
  ticketCardFromUrl,
  ticketDataViewConfig,
  ticketFiltersFromUrl,
  ticketServerScopeOf,
  type TicketServerScope,
} from './ticket-data-view.util';

/**
 * Quantos chamados a fila traz de uma vez: o maior pedaço que a API entrega. A lista (cards e
 * tabela) e o quadro usam a MESMA consulta; o que passar disso a tela avisa, e a busca e os
 * filtros vão ao servidor para chegar ao resto.
 */
export const TICKETS_BOARD_SIZE = MAX_PAGE_SIZE;

/** Os jeitos de ver a fila: a lista (tabela ou cards) ou o quadro por colunas. */
export const TICKET_QUEUE_VIEWS = ['list', 'kanban'] as const;

export type TicketQueueView = (typeof TICKET_QUEUE_VIEWS)[number];

/** O parâmetro do endereço que abre a fila já num modo (`?view=kanban`). */
export const TICKET_VIEW_PARAM = 'view';

/** Um sistema no filtro da fila de Sistema. */
export type TicketProjectFilterOption = { value: string; label: string };

/** Uma pessoa no filtro de responsável — com a foto, para achar pelo rosto. */
export type TicketAssigneeFilterOption = {
  value: string;
  label: string;
  avatar?: { name: string; url: string | null };
  separatorBefore?: boolean;
};

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type TicketListView = Omit<DataViewData<Ticket>, 'rows' | 'visibleRows'>;

export type TicketListModel = {
  data: {
    /** A ÁREA da fila — o contexto da rota (#13): os tipos de problema que o filtro oferece. */
    area: AreaContext;
    /** Os chamados que passaram nos recortes — o quadro mostra todos eles. */
    tickets: Ticket[];
    /** O pedaço da lista: a página dos cards, ou o que a tabela já rolou. */
    visibleTickets: Ticket[];
    /** Quantos casaram no servidor — pode ser mais do que os que vieram. */
    total: number;
    fetched: number;
    /** Os indicadores do atendimento, sobre TODOS os chamados da área: os números dos cards. */
    dashboard: TicketDashboard | null;
    /** As opções do filtro de departamento: as do RH e, depois da linha, as daqui. */
    departmentOptions: DepartmentChoice[];
    /** A faixa do recorte de um clique no Painel — nula quando a fila não veio de lá. */
    drillBanner: BoardDrillBanner | null;
    /** "Sem responsável" e, depois da linha, quem atende a área — com foto. */
    assigneeOptions: TicketAssigneeFilterOption[];
    /** Os sistemas cadastrados — só na fila de Sistema; vazio nas outras áreas. */
    projectOptions: TicketProjectFilterOption[];
    /** Lista (tabela ou cards) ou quadro. */
    queueView: TicketQueueView;
    view: TicketListView;
  };
  state: DataViewListState & {
    isDashboardLoading: boolean;
    error: string | null;
    /** Qual formato está sendo baixado agora — nulo quando nenhum. */
    exportingFormat: ReportFormat | null;
    exportError: string | null;
  };
  actions: DataViewActions & {
    /** Lista ou quadro — a escolha fica guardada por fila, e no endereço. */
    onViewChange: (view: TicketQueueView) => void;
    onRetry: () => void;
    onExportReport: (format: ReportFormat) => void;
    /** "Limpar recorte": a fila volta aos filtros dela. */
    onClearDrill: () => void;
    onBackToBoard: () => void;
  };
};

type ViewChoice = { view: TicketQueueView };

const VIEW_DEFAULTS: ViewChoice = { view: 'list' };

const VIEW_GUARDS: FieldGuards<ViewChoice> = { view: oneOf(...TICKET_QUEUE_VIEWS) };

export const TICKETS_QUERY_KEY = ['tickets'] as const;

/** O recorte da tela no formato da API, com a área (a fila é SEMPRE da área) e o do Painel. */
function apiScopeOf(scope: TicketServerScope, area: AreaContext, drill: BoardDrill | null) {
  return {
    ...scope,
    area,
    drill: drill ?? undefined,
    /* Sistema só existe na fila de Sistema: um filtro salvo noutra área nunca vai para a API. */
    projectId:
      area === 'sistema' && /^\d+$/.test(scope.projectId ?? '')
        ? Number(scope.projectId)
        : undefined,
  };
}

/**
 * O modo escolhido vai também para o ENDEREÇO (`?view=kanban`), sem recarregar nada: o link
 * copiado abre no mesmo modo, e o F5 não volta para o modo que a URL antiga dizia.
 */
function syncViewParam(view: TicketQueueView): void {
  const url = new URL(currentPage.url);
  if (view === 'kanban') url.searchParams.set(TICKET_VIEW_PARAM, view);
  if (view !== 'kanban') url.searchParams.delete(TICKET_VIEW_PARAM);
  if (url.href === currentPage.url.href) return;

  replaceState(url, currentPage.state ?? {});
}

/**
 * As opções do filtro de responsável. "Sem responsável" vem primeiro: é a fila de quem ainda
 * precisa ser pego, a pergunta mais comum. Depois, quem atende a área, com a foto do
 * admin-console.
 */
export function toAssigneeFilterOptions(
  people: readonly TicketAssigneeOption[],
): TicketAssigneeFilterOption[] {
  return [
    { value: TICKET_UNASSIGNED_FILTER, label: '(Sem responsável)' },
    ...people.map((person, index) => ({
      value: person.id,
      label: person.name,
      avatar: { name: person.name, url: person.avatarUrl ?? null },
      separatorBefore: index === 0,
    })),
  ];
}

/** As opções do filtro de sistema, do cadastro de Sistemas e Projetos. */
export function toProjectFilterOptions(
  projects: readonly { id: number; name: string }[],
): TicketProjectFilterOption[] {
  return projects.map((project) => ({ value: String(project.id), label: project.name }));
}

/**
 * Estado, consultas e handlers da fila de chamados do painel. ZERO marcação — a view recebe tudo
 * por props e não sabe de onde o dado veio (CONTRIBUTING §3).
 *
 * TELA DE DADOS (skill `ui-standards`): a busca avançada, o departamento, os filtros do painel, o
 * card e os indicadores vêm do `useDataView` (`ticket-data-view.util.ts`). A fila é a lista mais
 * longa do sistema, então o recorte TAMBÉM vai ao servidor (`ticketServerScopeOf`): a consulta
 * traz até `MAX_PAGE_SIZE` chamados do que casou, a lista pagina os cards e rola a tabela aqui, e o
 * quadro mostra o mesmo recorte. Com a fila cortada, o termo mais longo da busca vai também.
 *
 * Os números dos cards são os do atendimento inteiro da área (`/tickets/dashboard`), como já eram:
 * "quanto tempo levamos para resolver" não depende da busca. Os selos contam o que veio.
 *
 * Atender um chamado NÃO está aqui: ele tem a própria ficha (`/<contexto>/tickets/[id]`).
 *
 * `area` chega por parâmetro, e não de um estado global: cada contexto tem a própria rota, e a
 * área não muda enquanto a tela vive.
 */
export function useTicketListModel(input: { area: AreaContext }): TicketListModel {
  const { area } = input;
  /* "Agora" fica parado enquanto a tela está aberta: o chamado não muda de selo no meio da leitura. */
  const now = Date.now();
  /* O recorte de um clique no Painel (`?drill=`): soma ao filtro da fila. */
  const drill = useBoardDrillModel({ module: area, path: contextPath(area, '/tickets') });

  let exportingFormat = $state<ReportFormat | null>(null);
  let exportError = $state<string | null>(null);

  /* Lista ou quadro, por fila: quem trabalha a de Sistema no quadro não muda a de Infra. O
     endereço (`?view=kanban`) ganha do guardado — é por ele que o antigo `/system/kanban` chega. */
  const viewStore = persistedFilterStore<ViewChoice>({
    screen: `${area}-tickets-view`,
    defaults: VIEW_DEFAULTS,
    parse: fieldParser(VIEW_DEFAULTS, VIEW_GUARDS),
    fromUrl: urlParser(VIEW_DEFAULTS, VIEW_GUARDS),
  });
  const queueView = mirrorStore(viewStore);

  const config = ticketDataViewConfig(now);
  /* O recorte que vai ao servidor. Uma STORE, e não `$state`: esta versão do
     @tanstack/svelte-query recebe as opções como store. Nasce do estado de abertura da tela (o
     filtro guardado, ou o que o endereço pediu). */
  const serverScope = writable<TicketServerScope>({});

  const list = mirrorStore(
    createQuery(
      derived([serverScope, drill.store], ([scope, currentDrill]) => {
        const query = apiScopeOf(scope, area, currentDrill);

        return {
          queryKey: [...TICKETS_QUERY_KEY, 'list', query],
          queryFn: () => ticketsApi.list({ ...query, page: 1, pageSize: TICKETS_BOARD_SIZE }),
          placeholderData: keepPreviousData,
        };
      }),
    ),
  );

  const items = (): Ticket[] => list.current.data?.items ?? [];
  const dataView = useDataView(items, config, {
    /* Uma entrada por fila: o recorte de Infra não vaza para a de Sistema. */
    persist: { screen: `${area}-tickets-data`, fromUrl: ticketFiltersFromUrl },
    initialCardKey: ticketCardFromUrl(currentPage.url.searchParams),
    onChange: (next) =>
      serverScope.set(
        ticketServerScopeOf(
          next,
          serverSearchOf({
            search: next.search,
            isTruncated: (list.current.data?.total ?? 0) > items().length,
            current: get(serverScope).search ?? '',
          }),
        ),
      ),
  });
  serverScope.set(ticketServerScopeOf(dataView.current, ''));

  /* Os sistemas só existem na fila de Sistema: nas outras áreas a consulta nem sai. */
  const projects = mirrorStore(
    createQuery(
      writable({
        queryKey: ['software-projects', 'all'],
        queryFn: () => softwareProjectsApi.list({ page: 1, pageSize: 100 }),
        enabled: area === 'sistema',
        staleTime: 5 * 60 * 1000,
      }),
    ),
  );

  /* Os indicadores NÃO recebem o filtro: "quanto tempo levamos para resolver" é uma pergunta
     sobre o atendimento inteiro. Mas eles RECEBEM O CONTEXTO (#13): o contexto não é um filtro
     da tela, é a área em que a pessoa está trabalhando. */
  const dashboard = mirrorStore(
    createQuery(
      writable({
        queryKey: [...TICKETS_QUERY_KEY, 'dashboard', area],
        queryFn: () => ticketsApi.dashboard(area),
      }),
    ),
  );

  const departments = useDepartmentOptionsModel();

  /* Quem atende a área muda pouco: a lista vale por 5 minutos, e o filtro funciona mesmo
     enquanto ela não chega — só sem as fotos. */
  const assignees = mirrorStore(
    createQuery(
      writable({
        queryKey: [...TICKETS_QUERY_KEY, 'assignee-options', area],
        queryFn: () => ticketsApi.assigneeOptions(area),
        staleTime: 5 * 60 * 1000,
      }),
    ),
  );

  return {
    /* `get` em vez de valor: o objeto é montado uma vez e a tela lê dele a cada mudança. */
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return {
        area,
        tickets: rows,
        visibleTickets: visibleRows,
        total: list.current.data?.total ?? 0,
        fetched: items().length,
        dashboard: dashboard.current.data ?? null,
        departmentOptions: departments.options,
        assigneeOptions: toAssigneeFilterOptions(assignees.current.data ?? []),
        projectOptions: toProjectFilterOptions(projects.current.data?.items ?? []),
        drillBanner: drill.banner,
        queueView: queueView.current.view,
        view,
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
        isDashboardLoading: dashboard.current.isPending,
        error: readError(list.current.error),
        exportingFormat,
        exportError,
      };
    },
    actions: {
      ...dataView.actions,
      onViewChange: (nextView) => {
        if (queueView.current.view === nextView) return;
        viewStore.update(() => ({ view: nextView }));
        syncViewParam(nextView);
      },
      onExportReport: (format) => {
        exportError = null;
        exportingFormat = format;

        ticketsApi
          .exportReport(apiScopeOf(get(serverScope), area, drill.drill), format)
          .then(({ blob, fileName }) => triggerBrowserDownload(blob, fileName))
          .catch((error: unknown) => {
            exportError = readError(error) ?? 'Não consegui gerar o relatório.';
          })
          .finally(() => {
            exportingFormat = null;
          });
      },
      onClearDrill: drill.onClear,
      onBackToBoard: drill.onBack,
      onRetry: () => {
        void list.current.refetch();
        void dashboard.current.refetch();
      },
    },
  };
}
