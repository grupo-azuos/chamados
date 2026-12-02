<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type Ticket } from '@template/shared/schemas/ticket.schema';

  import { TICKET_KANBAN_COLUMNS } from '@template/shared/domain/ticket-kanban.util';

  import { type TicketDashboard } from '$lib/api/tickets.api';
  import TicketKanbanBoard from '$lib/components/azuos-ticket-kanban-board/azuos-ticket-kanban-board.svelte';
  import { fn } from 'storybook/test';

  import TicketListView from './azuos-ticket-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';

  function ticket(over: Partial<Ticket> = {}): Ticket {
    return {
      id: 1,
      protocol: 'CH-0001',
      status: 'open',
      priority: 'high',
      requesterName: 'Bia Costa',
      area: 'infra',
      department: 'financeiro',
      problemType: 'printer',
      participantAreas: [],
      anydeskId: null,
      contactPhone: '62999990001',
      notifyWhatsapp: true,
      description: 'A impressora da sala não puxa papel.',
      screenshotUrl: null,
      computerId: null,
      computerName: null,
      assignee: null,
      solution: null,
      createdAt: '2026-09-15T12:10:00.000Z',
      startedAt: null,
      resolvedAt: null,
      updatedAt: null,
      updatedBy: null,
      ...over,
    };
  }

  const tickets: Ticket[] = [
    ticket(),
    ticket({
      id: 2,
      protocol: 'CH-0002',
      status: 'in_progress',
      priority: 'medium',
      requesterName: 'Carlos Menezes',
      department: 'rh',
      problemType: 'network',
      assignee: 'Suporte TI',
    }),
    ticket({
      id: 3,
      protocol: 'CH-0003',
      status: 'resolved',
      priority: 'low',
      requesterName: 'Daniela Prado',
      department: 'comercial',
      problemType: 'slow_computer',
      solution: 'Troquei o disco por um SSD.',
    }),
    ticket({
      id: 4,
      protocol: 'CH-0004',
      status: 'cancelled',
      priority: 'low',
      requesterName: 'Eduardo Lima',
      department: 'cs',
      problemType: 'other',
    }),
  ];

  const dashboard: TicketDashboard = {
    total: 12,
    open: 5,
    inProgress: 2,
    waiting: 0,
    resolved: 4,
    cancelled: 1,
    averageResolutionHours: 1.8,
    byProblemType: [
      { key: 'printer', count: 4 },
      { key: 'network', count: 3 },
      { key: 'slow_computer', count: 2 },
    ],
    byDepartment: [
      { key: 'financeiro', count: 4 },
      { key: 'rh', count: 3 },
      { key: 'comercial', count: 2 },
    ],
  };

  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', tickets.length),
    indicatorCounts: { unassigned: 2, high: 1, recent: 3, cancelled: 0 },
  });
  const data = {
    area: 'infra' as const,
    tickets,
    visibleTickets: tickets,
    total: tickets.length,
    fetched: tickets.length,
    dashboard,
    departmentOptions: [],
    assigneeOptions: [],
    projectOptions: [],
    queueView: 'list' as const,
    view,
  };
  const none = { ...data, tickets: [], visibleTickets: [], total: 0, fetched: 0 };
  const actions = { ...dataViewActionsOf(fn), onRetry: fn(), onAnswer: fn(), onExportReport: fn() };

  /* O quadro como a fila o entrega: cada chamado na coluna do estágio dele. */
  const boardColumns = TICKET_KANBAN_COLUMNS.map((column) => ({
    id: column.status,
    title: column.title,
    tickets: tickets.filter((item) => item.status === column.status),
  }));

  const boardActions = {
    onOpenTicket: () => {},
    onMoveTicket: () => Promise.resolve(),
    onSetCardColor: () => {},
  };

  const { Story } = defineMeta({
    title: 'Components/AzuosTicketListView',
    component: TicketListView,
  });
</script>

<!-- O padrão: os números da área, os selos, a barra e os chamados em cards. -->
<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<!-- A lista: a tabela que rola, com a linha inteira abrindo a ficha. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', tickets.length) } }, state: SETTLED_DATA_VIEW, actions }} />

<!-- O MODO QUADRO: os mesmos números e filtros, e no lugar da lista o quadro por etapas. -->
<Story name="KanbanView" asChild>
  <TicketListView
    data={{ ...data, area: 'sistema', queueView: 'kanban' }}
    state={SETTLED_DATA_VIEW}
    actions={{ ...actions, onViewChange: () => {} }}
  >
    {#snippet board()}
      <TicketKanbanBoard data={{ columns: boardColumns, cardColors: {} }} actions={boardActions} />
    {/snippet}
  </TicketListView>
</Story>

<!-- A fila de SISTEMA: o filtro "Sistema" aparece no painel. -->
<Story
  name="SystemQueue"
  args={{ data: { ...data, area: 'sistema', projectOptions: [{ value: '7', label: 'Portal do cliente' }] }, state: SETTLED_DATA_VIEW, actions }}
/>

<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Loading" args={{ data: { ...none, dashboard: null }, state: { ...SETTLED_DATA_VIEW, isLoading: true, isDashboardLoading: true }, actions }} />

<Story name="Empty" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />

<!-- Um card escolhido e um selo marcado. -->
<Story
  name="Filtered"
  args={{ data: { ...data, view: { ...view, cardKey: 'open', indicatorKeys: ['unassigned'] } }, state: { ...SETTLED_DATA_VIEW, hasFilter: true }, actions }}
/>

<Story name="FilteredOut" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'Banco fora do ar.' }, actions }} />

<!-- Caso limite: a fila passou do teto — a tela avisa. -->
<Story name="Truncated" args={{ data: { ...data, total: 900 }, state: { ...SETTLED_DATA_VIEW, isTruncated: true }, actions }} />
