<!--
  @component
  A FILA DE CHAMADOS do painel do TI — na TELA DE DADOS do grupo (`AzuosDataView`, skill
  `ui-standards`).

  - Cabeçalho: "Chamados", com o relatório (Excel, Word, PDF) do recorte à vista.
  - Cards principais: Abertos, Em atendimento, Aguardando (solicitante, terceiro ou peça) e
    Resolvidos (com o tempo médio). Os números são os do atendimento inteiro da área.
  - Outros indicadores: Sem responsável, Urgência alta, Abertos na semana e Cancelados.
  - Barra: a busca avançada, o DEPARTAMENTO em destaque e o "Filtros" com a situação, a urgência,
    o tipo de problema (os da área), o responsável (com a foto) e, na fila de Sistema, o sistema.
  - DOIS MODOS de ver a mesma fila, na troca da barra da lista: a LISTA — cards (padrão, paginados;
    o card inteiro abre a ficha) ou a tabela (rola; a linha inteira abre a ficha) — e o QUADRO
    (`board`, o `AzuosTicketKanbanBoard`), com todos os chamados do recorte em colunas por etapa.

  Não há botão de excluir, e a ausência é a regra do sistema: chamado sai da fila mudando de
  estágio, nunca sumindo — e o estágio muda na FICHA, lançando um histórico.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import { type DepartmentChoice } from '@template/shared/domain/department.util';
  import {
    ticketAreaLabel,
    ticketDepartmentLabel,
    ticketProblemTypeLabel,
    ticketProblemTypeOptionsForArea,
    type TicketArea,
  } from '@template/shared/domain/ticket-catalog.util';
  import {
    TICKET_PRIORITIES,
    TICKET_PRIORITY_LABELS,
    TICKET_STATUS_LABELS,
    TICKET_STATUSES,
    ticketPriorityLabel,
    ticketPriorityTone,
    ticketStatusLabel,
    ticketStatusTone,
  } from '@template/shared/domain/ticket-status.util';
  import { type ReportFormat } from '@template/shared/schemas/report.schema';
  import { TICKET_UNASSIGNED_FILTER, type Ticket } from '@template/shared/schemas/ticket.schema';
  import type { Snippet } from 'svelte';

  import { type TicketDashboard } from '$lib/api/tickets.api';
  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import {
    type TicketAssigneeFilterOption,
    type TicketListView,
    type TicketProjectFilterOption,
  } from '$lib/hooks/use-ticket-list/use-ticket-list.svelte';

  /** Lista (tabela ou cards) ou quadro. */
  export type TicketListViewMode = 'list' | 'kanban';

  export type AzuosTicketListViewProps = {
    data: {
      /** A área da fila: é ela que diz quais tipos de problema o filtro oferece. */
      area: TicketArea;
      tickets: Ticket[];
      visibleTickets: Ticket[];
      total: number;
      fetched: number;
      dashboard: TicketDashboard | null;
      departmentOptions?: DepartmentChoice[];
      assigneeOptions?: TicketAssigneeFilterOption[];
      projectOptions?: TicketProjectFilterOption[];
      /** O modo à vista. Sem ele, lista. */
      queueView?: TicketListViewMode;
      view: TicketListView;
    };
    state: DataViewListState & {
      isDashboardLoading?: boolean;
      error: string | null;
      exportingFormat?: ReportFormat | null;
      exportError?: string | null;
    };
    actions: DataViewActions & {
      onRetry: () => void;
      onAnswer: (ticket: Ticket) => void;
      onExportReport: (format: ReportFormat) => void;
      /** Lista ou quadro. Sem ela (ou sem `board`), a troca só tem tabela e cards. */
      onViewChange?: (view: TicketListViewMode) => void;
    };
    /** O quadro do modo kanban — com os chamados desta mesma fila, já filtrados. */
    board?: Snippet;
  };

  const STATUS_OPTIONS = TICKET_STATUSES.map((status) => ({
    value: status,
    label: TICKET_STATUS_LABELS[status],
    tone: ticketStatusTone(status),
  }));

  const PRIORITY_OPTIONS = TICKET_PRIORITIES.map((priority) => ({
    value: priority,
    label: TICKET_PRIORITY_LABELS[priority],
    tone: ticketPriorityTone(priority),
  }));

  /**
   * O tempo médio em palavras. Nulo NÃO vira "0 h": zero anunciaria atendimento instantâneo num
   * sistema que ainda não resolveu nada. Abaixo de uma hora sai em minutos, porque "0,3 h" ninguém lê.
   */
  export function formatAverage(hours: number | null | undefined): string {
    if (hours === null || hours === undefined) return '—';
    if (hours < 1) return `${Math.round(hours * 60)} min`;

    return `${hours.toFixed(1).replace('.', ',')} h`;
  }

  /** O departamento, à vista ao lado da busca: os nomes vêm do RH e crescem. */
  export function ticketDepartmentField(value: string, options: DepartmentChoice[]): FilterPanelField {
    return {
      key: 'department',
      label: 'Departamento',
      control: 'select',
      ariaLabel: 'Filtrar por departamento',
      allLabel: 'Todos os departamentos',
      value,
      options,
      searchPlaceholder: 'Buscar departamento…',
    };
  }

  /**
   * O painel "Todos os filtros": a situação, a urgência, o tipo de problema (os DA ÁREA — "Impressora"
   * não é assunto de quem cuida de cadeira e mesa), o responsável (o campo de pessoa, com a foto, e
   * "(Sem responsável)" antes) e, só na fila de Sistema, o sistema.
   */
  export function ticketPanelFields(input: {
    values: Record<string, string>;
    area: TicketArea;
    assigneeOptions: TicketAssigneeFilterOption[];
    projectOptions: TicketProjectFilterOption[];
  }): FilterPanelField[] {
    const { values } = input;
    const people = input.assigneeOptions
      .filter((option) => option.value !== TICKET_UNASSIGNED_FILTER)
      .map((option) => ({ id: option.value, name: option.label, photo: option.avatar?.url ?? null }));
    const fields: FilterPanelField[] = [
      {
        key: 'status',
        label: 'Situação',
        control: 'select',
        ariaLabel: 'Filtrar por situação',
        allLabel: 'Todas',
        value: values.status ?? '',
        options: STATUS_OPTIONS,
      },
      {
        key: 'priority',
        label: 'Urgência',
        control: 'pills',
        ariaLabel: 'Filtrar por urgência',
        allLabel: 'Qualquer',
        value: values.priority ?? '',
        options: PRIORITY_OPTIONS,
      },
      {
        key: 'problemType',
        label: 'Tipo de problema',
        control: 'select',
        ariaLabel: 'Filtrar por tipo de problema',
        allLabel: 'Todos os tipos',
        value: values.problemType ?? '',
        options: ticketProblemTypeOptionsForArea(input.area),
      },
      {
        key: 'assigneeId',
        label: 'Responsável',
        control: 'person',
        ariaLabel: 'Filtrar por responsável',
        allLabel: 'Todos os responsáveis',
        value: values.assigneeId ?? '',
        options: [{ value: TICKET_UNASSIGNED_FILTER, label: '(Sem responsável)' }],
        people,
      },
    ];
    if (input.area !== 'sistema') return fields;

    return [
      ...fields,
      {
        key: 'projectId',
        label: 'Sistema',
        control: 'select',
        ariaLabel: 'Filtrar por sistema',
        allLabel: 'Todos os sistemas',
        value: values.projectId ?? '',
        options: input.projectOptions,
        searchPlaceholder: 'Buscar sistema…',
      },
    ];
  }
</script>

<script lang="ts">
  import CalendarPlus from '@lucide/svelte/icons/calendar-plus';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleSlash from '@lucide/svelte/icons/circle-slash';
  import Flame from '@lucide/svelte/icons/flame';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import Headset from '@lucide/svelte/icons/headset';
  import Hourglass from '@lucide/svelte/icons/hourglass';
  import Inbox from '@lucide/svelte/icons/inbox';
  import UserX from '@lucide/svelte/icons/user-x';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import ReportExportActions from '$lib/components/azuos-report-export-actions/azuos-report-export-actions.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import {
    type AzuosViewMode,
  } from '$lib/components/azuos-view-mode-toggle/azuos-view-mode-toggle.svelte';
  import { useMediaQuery, XL_BREAKPOINT } from '$lib/hooks/use-media-query/use-media-query.svelte';
  import { useTableViewModel } from '$lib/hooks/use-table-view/use-table-view.svelte';
  import {
    Table,
    TableActionsCell,
    TableActionsHead,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableText,
  } from '$lib/components/azuos-table/azuos-table';
  import TicketCard from '$lib/components/azuos-ticket-card/azuos-ticket-card.svelte';

  let { data, state: viewState, actions, board }: AzuosTicketListViewProps = $props();

  const tableView = useTableViewModel();
  const narrow = useMediaQuery(XL_BREAKPOINT);

  const view = $derived(data.view);
  const dashboard = $derived(data.dashboard);

  /* O quadro só existe quando a rota o entrega E sabe trocar de modo. */
  const hasBoard = $derived(Boolean(board && actions.onViewChange));
  const isBoard = $derived(hasBoard && data.queueView === 'kanban');
  const availableViewModes = $derived<AzuosViewMode[]>(
    hasBoard ? ['table', 'cards', 'board'] : ['table', 'cards'],
  );
  const currentViewMode = $derived<AzuosViewMode>(
    isBoard ? 'board' : tableView.forceCards || narrow.current ? 'cards' : 'table',
  );

  function handleViewModeChange(mode: AzuosViewMode) {
    if (mode === 'board') {
      actions.onViewChange?.('kanban');
      return;
    }

    if (isBoard) {
      actions.onViewChange?.('list');
    }

    if (mode === 'cards' && !tableView.forceCards) {
      tableView.actions.onToggle();
    } else if (mode === 'table' && tableView.forceCards) {
      tableView.actions.onToggle();
    }
  }

  const summaryCards = $derived([
    { key: 'open', label: 'Abertos', value: dashboard?.open ?? 0, icon: CircleAlert, tone: 'danger' as const },
    { key: 'in_progress', label: 'Em atendimento', value: dashboard?.inProgress ?? 0, icon: Headset, tone: 'info' as const },
    {
      key: 'waiting',
      label: 'Aguardando',
      value: dashboard?.waiting ?? 0,
      hint: 'solicitante, terceiro ou peça',
      icon: Hourglass,
      tone: 'warning' as const,
    },
    /* O tempo médio mora AQUI, e não num quinto cartão: quatro por linha é o limite do que se
       compara de relance, e a média é uma leitura dos resolvidos. */
    {
      key: 'solved',
      label: 'Resolvidos',
      value: dashboard?.resolved ?? 0,
      hint: dashboard?.resolved ? `tempo médio: ${formatAverage(dashboard.averageResolutionHours)}` : 'nada resolvido ainda',
      icon: CircleCheck,
      tone: 'success' as const,
    },
  ]);

  const indicators = $derived([
    { key: 'unassigned', label: 'Sem responsável', count: view.indicatorCounts.unassigned ?? 0, tone: 'warning' as const, icon: UserX },
    { key: 'high', label: 'Urgência alta', count: view.indicatorCounts.high ?? 0, tone: 'danger' as const, icon: Flame },
    { key: 'recent', label: 'Abertos na semana', count: view.indicatorCounts.recent ?? 0, tone: 'brand' as const, icon: CalendarPlus },
    { key: 'cancelled', label: 'Cancelados', count: view.indicatorCounts.cancelled ?? 0, tone: 'neutral' as const, icon: CircleSlash },
  ]);

  /* A foto de quem atende vem das opções do filtro de responsável, que já trazem o rosto. */
  function photoOf(assigneeId: string | null | undefined): string | null {
    if (!assigneeId) return null;

    return data.assigneeOptions?.find((option) => option.value === assigneeId)?.avatar?.url ?? null;
  }

  function formatDate(value: string): string {
    return new Date(value).toLocaleDateString('pt-BR');
  }
</script>

<DataView
  data={{
    title: 'Chamados',
    description: 'O que o pessoal pediu, e em que pé está.',
    noun: ['chamado', 'chamados'],
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Protocolo, quem abriu, descrição, responsável ou solução' },
    featured: ticketDepartmentField(view.featuredValue, data.departmentOptions ?? []),
    panelFields: ticketPanelFields({
      values: view.panelValues,
      area: data.area,
      assigneeOptions: data.assigneeOptions ?? [],
      projectOptions: data.projectOptions ?? [],
    }),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhum chamado ainda',
      description: 'Quando alguém abrir um chamado na página pública, ele aparece aqui.',
    },
  }}
  ui={{
    emptyIcon: Inbox,
    viewToggle: {
      data: {
        modes: availableViewModes,
        value: currentViewMode,
      },
      actions: {
        onChange: handleViewModeChange,
      },
    },
  }}
  state={{
    isLoading: viewState.isLoading,
    isRefetching: viewState.isRefetching,
    isCountsLoading: viewState.isDashboardLoading,
    error: viewState.error,
    isEmpty: viewState.isEmpty,
    isFilteredOut: viewState.isFilteredOut,
    hasFilter: viewState.hasFilter,
    isBoard,
  }}
  {actions}
  {board}
>
  {#snippet headerActions()}
    <ReportExportActions
      state={{ exportingFormat: viewState.exportingFormat ?? null }}
      actions={{ onExport: actions.onExportReport }}
    />
  {/snippet}

  {#snippet notice()}
    {#if viewState.exportError}
      <ErrorState data={{ message: viewState.exportError }} ui={{ variant: 'inline' }} />
    {/if}
    <!-- Truncar calado é mentir sobre o tamanho da fila. -->
    {#if viewState.isTruncated}
      <p class="text-ink-500 text-xs">
        Vieram {data.fetched} de {data.total} chamados. A busca e os filtros também procuram no servidor: use-os para
        chegar ao que procura.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleTickets as ticket (ticket.id)}
      <TicketCard data={{ ticket, assigneePhoto: photoOf(ticket.assigneeId) }} actions={{ onOpen: actions.onAnswer }} />
    {/each}
  {/snippet}

  {#snippet table()}
    <div data-slot="ticket-table-desktop">
      <Table class="min-w-[980px]">
        <TableHeader>
          <TableRow>
            <TableHead>Protocolo</TableHead>
            <TableHead>Quem abriu</TableHead>
            <TableHead>Área</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Máquina</TableHead>
            <TableHead>Urgência</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead>Aberto em</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleTickets as ticket (ticket.id)}
            <!-- A linha inteira abre o chamado (clique e teclado), não só o ícone da direita. -->
            <TableRow aria-label={`Abrir o chamado ${ticket.protocol}`} onOpen={() => actions.onAnswer(ticket)}>
              <TableCell class="text-ink-900 font-mono text-xs font-semibold whitespace-nowrap">{ticket.protocol}</TableCell>
              <TableCell>
                <span class="text-ink-900 block font-medium">
                  <TableText data={{ text: ticket.requesterName }} ui={{ className: 'max-w-72' }} />
                </span>
                <span class="text-ink-500 block text-xs">
                  <TableText data={{ text: ticketDepartmentLabel(ticket.department) }} ui={{ className: 'max-w-72' }} />
                </span>
              </TableCell>
              <TableCell class="text-ink-700">
                <TableText data={{ text: ticketAreaLabel(ticket.area) }} ui={{ className: 'max-w-36' }} />
              </TableCell>
              <TableCell class="text-ink-700">
                <TableText data={{ text: ticketProblemTypeLabel(ticket.problemType) }} ui={{ className: 'max-w-36' }} />
              </TableCell>
              <!-- A maioria dos chamados não tem máquina: o traço diz "ainda não vinculado". -->
              <TableCell class="text-ink-700">
                <TableText data={{ text: ticket.computerName, empty: '—' }} ui={{ className: 'max-w-36' }} />
              </TableCell>
              <TableCell>
                <StatusBadge
                  data={{ label: ticketPriorityLabel(ticket.priority) }}
                  ui={{ tone: ticketPriorityTone(ticket.priority), size: 'sm' }}
                />
              </TableCell>
              <TableCell>
                <StatusBadge data={{ label: ticketStatusLabel(ticket.status) }} ui={{ tone: ticketStatusTone(ticket.status), size: 'sm' }} />
              </TableCell>
              <TableCell class="text-ink-500 text-xs whitespace-nowrap">{formatDate(ticket.createdAt)}</TableCell>
              <!-- A ação da linha é só ícone, na coluna estreita presa à direita. -->
              <TableActionsCell>
                <ActionButton
                  data={{ label: `Abrir o chamado ${ticket.protocol}` }}
                  ui={{ variant: 'ghost', size: 'sm', icon: FolderOpen, isIconOnly: true }}
                  actions={{ onClick: () => actions.onAnswer(ticket) }}
                />
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
        {#snippet footer()}
          <span>Fila de chamados sincronizada em tempo real</span>
          <span>{data.tickets.length} chamado(s) no recorte</span>
        {/snippet}
      </Table>
    </div>
  {/snippet}
</DataView>
