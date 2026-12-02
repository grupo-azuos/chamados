import { goto } from '$app/navigation';
import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import { type DepartmentChoice, isNotInformed } from '@template/shared/domain/department.util';
import { compareMachines, type NumberedMachine } from '@template/shared/domain/machine-number.util';
import { matchesUpgradeFilter } from '@template/shared/domain/computer-upgrade.util';
import { type BoardDrill } from '@template/shared/schemas/board-drill.schema';
import {
  COMPUTER_NO_DEPARTMENT_FILTER,
  type Computer,
  type ComputerListItem,
} from '@template/shared/schemas/computer.schema';
import { type MaintenanceSchedule } from '@template/shared/schemas/maintenance.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { type ReportFormat } from '@template/shared/schemas/report.schema';
import { derived, get, writable } from 'svelte/store';

import { page as currentPage } from '$app/state';
import { computersApi } from '$lib/api/computers.api';
import { type AzuosPersonPickerPerson } from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
import { readError } from '$lib/api/http-client';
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
import {
  allSchedulesQuery,
  schedulesByComputer,
} from '$lib/hooks/use-maintenance-schedule/use-maintenance-schedule.svelte';
import { useDepartmentOptionsModel } from '$lib/hooks/use-department-options/use-department-options.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { contextPath } from '$lib/navigation/navigation';
import { triggerBrowserDownload } from '$lib/utils/download-file.util';

import {
  computerCardFromUrl,
  computerDataViewConfig,
  computerFiltersFromUrl,
  computerReportScopeOf,
} from './computer-data-view.util';

/** Os números do topo de antes: o estado do parque de relance (o resumo, que não segue o filtro). */
export type ComputerSummary = {
  total: number;
  online: number;
  offline: number;
  /** Com algum alerta aberto agora, de qualquer peça. */
  withAlerts: number;
  cpuHigh: number;
  memoryHigh: number;
  critical: number;
  attention: number;
  /** Cadastradas cujo agente nunca conectou — falta instalar o agente nelas. */
  neverSeen: number;
  /** Em uso e aquém em algum ponto: pouca memória, pouco disco ou processador antigo. */
  needsUpgrade: number;
};

/** Por qual coluna a lista está em ordem. `number` é o número da máquina, pelo nome físico. */
export const COMPUTER_SORT_FIELDS = [
  'number',
  'responsible',
  'health',
  'tickets',
  'lastSeen',
] as const;

export type ComputerSortField = (typeof COMPUTER_SORT_FIELDS)[number];

export type ComputerSort = { field: ComputerSortField; direction: 'asc' | 'desc' };

export const DEFAULT_COMPUTER_SORT: ComputerSort = { field: 'number', direction: 'asc' };

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type ComputerListView = Omit<DataViewData<ComputerListItem>, 'rows' | 'visibleRows'>;

export type ComputerListModel = {
  data: {
    /** As máquinas que passaram nos recortes, na ordem pedida pela tabela. */
    computers: ComputerListItem[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visibleComputers: ComputerListItem[];
    /** Quantas existem no servidor — pode ser mais do que as que vieram. */
    total: number;
    fetched: number;
    /** Quantas máquinas sem o agente instalado — a ressalva do card "Em atenção". */
    neverSeen: number;
    /** O dia agendado de cada máquina (`AAAA-MM-DD`), pelo id. Só as que têm agendamento. */
    scheduledFor: Record<number, string>;
    /** As opções do filtro de departamento: só as OFICIAIS do RH, com o id como valor. */
    departmentOptions: DepartmentChoice[];
    /** As pessoas do filtro "Responsável": quem responde por alguma máquina, com a foto. */
    responsibleOptions: AzuosPersonPickerPerson[];
    /** A faixa do recorte do Painel, quando a lista veio de um clique num bloco. */
    drillBanner: BoardDrillBanner | null;
    /** A ordem em vigor — é ela que decide a seta do cabeçalho da tabela. */
    sort: ComputerSort;
    view: ComputerListView;
  };
  state: DataViewListState & {
    error: string | null;
    /** Qual formato está sendo baixado agora — nulo quando nenhum. */
    exportingFormat: ReportFormat | null;
    exportError: string | null;
  };
  actions: DataViewActions & {
    /** Mesma coluna inverte a direção; outra coluna começa em ordem crescente. */
    onSortChange: (field: ComputerSortField) => void;
    onRetry: () => void;
    onOpen: (computer: Computer) => void;
    onExportReport: (format: ReportFormat) => void;
    onClearDrill: () => void;
    onBackToBoard: () => void;
  };
};

/** O nome desta tela no armazém dos filtros. Estável: renomear faz todo mundo perder o salvo. */
export const COMPUTER_LIST_FILTER_SCREEN = 'infra-computers';

export const COMPUTERS_QUERY_KEY = ['computers'] as const;
export const COMPUTER_NAME_REFRESH_MS = 60_000;

/** O que vai ao servidor: a busca (só com a lista cortada) e se as arquivadas vêm. */
type ServerScope = { search: string; includeArchived: boolean };

/**
 * As opções do filtro de departamento: "Não informado" logo abaixo de "Todos os departamentos" e,
 * depois de uma linha, os departamentos do RH. "Não informado" junta a máquina sem departamento
 * e a que está no "Não informado" do RH — é o recorte que mais se procura para arrumar o parque.
 */
export function inventoryDepartmentOptions(
  official: readonly DepartmentChoice[],
): DepartmentChoice[] {
  const departments = official.filter((option) => !isNotInformed(option.label));

  return [
    { value: COMPUTER_NO_DEPARTMENT_FILTER, label: 'Não informado' },
    ...departments.map((option, index) =>
      index === 0 ? { ...option, separatorBefore: true } : option,
    ),
  ];
}

/**
 * O resumo do parque.
 *
 * Exportado e puro para ter teste próprio: é ele que decide o que a pessoa lê como "o estado
 * do parque hoje", e errar uma contagem aqui é dizer que está tudo bem quando não está.
 */
/** O dia agendado de cada máquina, pelo id — o que a linha da lista precisa saber. */
export function scheduledDayByComputer(
  schedules: readonly MaintenanceSchedule[] | undefined,
): Record<number, string> {
  return Object.fromEntries(
    [...schedulesByComputer(schedules)].map(([computerId, schedule]) => [
      computerId,
      schedule.scheduledFor,
    ]),
  );
}

/** O que a regra do número lê de uma máquina da lista: nomes, departamento e tipo. */
export function toNumberedMachine(computer: Computer): NumberedMachine {
  return {
    name: computer.name,
    displayName: computer.displayName,
    hostname: computer.hardware?.hostname ?? null,
    department: computer.departmentName,
    kind: computer.kind,
  };
}

/**
 * A lista na ordem do NÚMERO da máquina, pelo nome físico: ANALYZE-D01, ANALYZE-N01,
 * CERTIFICADO-D01, CERTIFICADO-D02… É como o TI conta o parque e como acha uma máquina
 * rolando a tela. Antes ela vinha da pior saúde para a melhor — quem quer as críticas tem o
 * filtro e o cartão do topo.
 */
export function sortByMachineNumber<T extends Computer>(computers: readonly T[]): T[] {
  return [...computers].sort((a, b) => compareMachines(toNumberedMachine(a), toNumberedMachine(b)));
}

/** O valor de cada máquina na coluna pedida. Nulo vai sempre para o fim, nas duas direções. */
const SORT_VALUE: Record<
  Exclude<ComputerSortField, 'number'>,
  (computer: ComputerListItem) => string | number | null
> = {
  responsible: (computer) => computer.responsibleName?.trim() || null,
  /* Nota crescente = pior saúde primeiro: é o que quem ordena por saúde está procurando. */
  health: (computer) => computer.healthScore,
  tickets: (computer) => computer.ticketsThisMonth,
  lastSeen: (computer) => (computer.lastSeenAt ? Date.parse(computer.lastSeenAt) : null),
};

function compareValues(a: string | number, b: string | number): number {
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, 'pt-BR');

  return Number(a) - Number(b);
}

/**
 * A lista na ordem pedida pelo cabeçalho da tabela. Empate cai no número da máquina, para a
 * ordem não "pular" a cada atualização de 60 segundos.
 *
 * Exportada e pura para ter teste próprio: a ordenação acontece aqui, e não no servidor, porque a
 * lista inteira (até 200) já está na tela e o número da máquina não se ordena em SQL.
 */
export function sortComputers(
  computers: readonly ComputerListItem[],
  sort: ComputerSort,
): ComputerListItem[] {
  const byNumber = sortByMachineNumber(computers);
  const direction = sort.direction === 'asc' ? 1 : -1;
  if (sort.field === 'number') return sort.direction === 'asc' ? byNumber : byNumber.reverse();

  const valueOf = SORT_VALUE[sort.field];
  /* Objeto comum, e não `Map`: é uma tabela de consulta descartável, sem reatividade. */
  const position: Record<number, number> = Object.fromEntries(
    byNumber.map((computer, index) => [computer.id, index]),
  );

  return byNumber.sort((a, b) => {
    const left = valueOf(a);
    const right = valueOf(b);
    if (left === null || right === null) {
      return (left === null ? 1 : 0) - (right === null ? 1 : 0) || tieBreak(a, b, position);
    }

    return compareValues(left, right) * direction || tieBreak(a, b, position);
  });
}

function tieBreak(
  a: ComputerListItem,
  b: ComputerListItem,
  position: Record<number, number>,
): number {
  return (position[a.id] ?? 0) - (position[b.id] ?? 0);
}

/** A ordem que o clique no cabeçalho pede: mesma coluna inverte, outra começa crescente. */
export function nextSort(current: ComputerSort, field: ComputerSortField): ComputerSort {
  if (current.field !== field) return { field, direction: 'asc' };

  return { field, direction: current.direction === 'asc' ? 'desc' : 'asc' };
}

/** A página que existe: com o filtro mais estreito, a página 3 de antes pode não existir mais. */
export function clampPage(page: number, total: number, pageSize: number): number {
  const last = Math.max(1, Math.ceil(total / pageSize));

  return Math.min(Math.max(1, page), last);
}

/**
 * As pessoas do filtro "Responsável": quem responde por ALGUMA máquina do parque, uma vez só,
 * com a foto do admin-console e em ordem de nome. O id e a foto vêm do servidor, que casou o
 * nome do cadastro com o diretório.
 *
 * Só quem tem máquina, e não o escritório inteiro: escolher alguém sem máquina daria sempre a
 * lista vazia. Nome digitado que não bate com ninguém do diretório não vira opção — não há id
 * para guardar —, mas continua achável pela busca.
 *
 * Exportada e pura para ter teste próprio.
 */
export function responsibleOptionsOf(
  computers: readonly ComputerListItem[],
): AzuosPersonPickerPerson[] {
  /* Objeto comum, e não `Map`: é uma tabela de consulta descartável, sem reatividade. */
  const people: Record<string, AzuosPersonPickerPerson> = {};
  for (const computer of computers) {
    if (!computer.responsibleId || people[computer.responsibleId]) continue;
    people[computer.responsibleId] = {
      id: computer.responsibleId,
      name: computer.responsibleName?.trim() || '(Pessoa fora da lista do escritório)',
      photo: computer.responsibleAvatarUrl ?? null,
    };
  }

  return Object.values(people).sort((left, right) => left.name.localeCompare(right.name, 'pt-BR'));
}

export function summarizeComputers(computers: readonly ComputerListItem[]): ComputerSummary {
  return {
    total: computers.length,
    online: computers.filter((computer) => computer.isOnline).length,
    offline: computers.filter((computer) => !computer.isOnline).length,
    withAlerts: computers.filter((computer) => computer.activeAlerts > 0).length,
    cpuHigh: computers.filter((computer) => computer.activeAlertMetrics.includes('cpu')).length,
    memoryHigh: computers.filter((computer) => computer.activeAlertMetrics.includes('memory'))
      .length,
    critical: computers.filter((computer) => computer.healthStatus === 'critical').length,
    attention: computers.filter((computer) => computer.healthStatus === 'attention').length,
    neverSeen: computers.filter((computer) => computer.lastSeenAt === null).length,
    /* A mesma régua do aviso do cartão e do filtro do servidor. A lista do resumo já vem sem
       arquivadas e descartadas, que não recebem peça. */
    needsUpgrade: computers.filter((computer) =>
      matchesUpgradeFilter(computer.hardware ?? {}, 'any'),
    ).length,
  };
}

/**
 * Estado, consultas e handlers do inventário. ZERO marcação — a view recebe tudo por props e
 * não sabe de onde o dado veio (CONTRIBUTING §3).
 *
 * TELA DE DADOS (skill `ui-standards`): o parque vem inteiro da API (até `MAX_PAGE_SIZE`, com o
 * recorte do Painel), e a busca avançada, o departamento, os filtros do painel (responsável,
 * conexão, saúde, recursos, upgrade, tipo, alertas, preventiva), os cards e os indicadores valem
 * aqui (`useDataView`, `computer-data-view.util.ts`). Os filtros ficam guardados por pessoa, como
 * já ficavam; o endereço do Painel (`?healthStatus=critical`) abre no card. "Arquivadas" vai ao
 * servidor; com o parque cortado, o termo mais longo da busca também. O relatório sai com o
 * recorte à vista.
 *
 * Cadastrar e abrir a ficha NÃO estão aqui: o cadastro tem view-model próprio
 * (`use-computer-form`) e a ficha é outra rota.
 */
export function useComputerListModel(): ComputerListModel {
  /* O recorte que vai ao servidor. Uma STORE: esta versão do @tanstack/svelte-query recebe as
     opções como store. */
  const serverScope = writable<ServerScope>({ search: '', includeArchived: false });
  /* O recorte de um clique no Painel (`?drill=`): soma ao filtro do inventário. */
  const drill = useBoardDrillModel({ module: 'infra', path: contextPath('infra', '/computers') });

  let exportingFormat = $state<ReportFormat | null>(null);
  let exportError = $state<string | null>(null);
  let sort = $state<ComputerSort>(DEFAULT_COMPUTER_SORT);

  const list = mirrorStore(
    createQuery(
      derived([serverScope, drill.store], ([scope, currentDrill]) => {
        const query = queryOf(scope, currentDrill);

        return {
          queryKey: [...COMPUTERS_QUERY_KEY, 'list', query],
          queryFn: () => computersApi.list({ ...query, page: 1, pageSize: MAX_PAGE_SIZE }),
          refetchInterval: COMPUTER_NAME_REFRESH_MS,
          placeholderData: keepPreviousData,
        };
      }),
    ),
  );

  /* Os agendamentos vêm da Manutenção, numa consulta à parte: o agendamento é dela, e a
     lista só mostra. */
  const schedules = mirrorStore(allSchedulesQuery());
  const departments = useDepartmentOptionsModel();

  const items = (): ComputerListItem[] => list.current.data?.items ?? [];
  const sorted = $derived(sortComputers(items(), sort));
  const dataView = useDataView(() => sorted, computerDataViewConfig, {
    persist: { screen: COMPUTER_LIST_FILTER_SCREEN, fromUrl: computerFiltersFromUrl },
    initialCardKey: computerCardFromUrl(currentPage.url.searchParams),
    onChange: (next) =>
      serverScope.set({
        search: serverSearchOf({
          search: next.search,
          isTruncated: (list.current.data?.total ?? 0) > items().length,
          current: get(serverScope).search,
        }),
        includeArchived: next.panel.archived === 'yes',
      }),
  });
  serverScope.set({ search: '', includeArchived: dataView.current.panel.archived === 'yes' });

  return {
    /* `get` em vez de valor: o objeto é montado uma vez e a tela lê dele a cada mudança. */
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return {
        computers: rows,
        visibleComputers: visibleRows,
        total: list.current.data?.total ?? 0,
        fetched: items().length,
        neverSeen: rows.filter((computer) => computer.lastSeenAt === null).length,
        scheduledFor: scheduledDayByComputer(schedules.current.data),
        departmentOptions: inventoryDepartmentOptions(departments.officialOptions),
        responsibleOptions: responsibleOptionsOf(items()),
        drillBanner: drill.banner,
        sort,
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
        error: readError(list.current.error),
        exportingFormat,
        exportError,
      };
    },
    actions: {
      ...dataView.actions,
      onSortChange: (field) => {
        sort = nextSort(sort, field);
        dataView.actions.onPageChange(1);
      },
      onRetry: () => void list.current.refetch(),
      /* A navegação mora no view-model: componente de UI não navega (CONTRIBUTING §3). */
      onOpen: (computer) => void goto(`/infra/computers/${computer.id}`),
      onExportReport: (format) => {
        exportError = null;
        exportingFormat = format;

        computersApi
          .exportReport(
            { ...computerReportScopeOf(dataView.current), drill: drill.drill ?? undefined },
            format,
          )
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
    },
  };
}

function queryOf(scope: ServerScope, drill: BoardDrill | null) {
  return {
    drill: drill ?? undefined,
    search: scope.search || undefined,
    includeArchived: scope.includeArchived || undefined,
  };
}
