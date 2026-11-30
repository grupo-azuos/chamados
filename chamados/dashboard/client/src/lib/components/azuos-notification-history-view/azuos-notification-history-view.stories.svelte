<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type Notification } from '@template/shared/schemas/notification.schema';
  import { fn } from 'storybook/test';

  import NotificationHistoryView from './azuos-notification-history-view.svelte';

  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

  /* Notificações inventadas. */
  const items: Notification[] = [
    {
      id: '0196f3e8-0000-7000-8000-00000000a001',
      topic: 'ticket.closed',
      severity: 'info',
      title: 'Chamado CH-0042 concluído',
      body: 'Ana Lima: troquei o rolete da impressora.',
      action: { label: 'Acompanhar o chamado', to: '/support/tickets' },
      createdAt: minutesAgo(15),
      readAt: null,
    },
    {
      id: '0196f3e8-0000-7000-8000-00000000a002',
      topic: 'ticket.status-changed',
      severity: 'normal',
      title: 'Chamado CH-0039: Aguardando terceiro ou peça',
      body: 'Caio Reis: o cabo novo chega amanhã.',
      action: { label: 'Acompanhar o chamado', to: '/support/tickets' },
      createdAt: minutesAgo(60 * 5),
      readAt: minutesAgo(60 * 4),
    },
    {
      id: '0196f3e8-0000-7000-8000-00000000a003',
      topic: 'maintenance.scheduled',
      severity: 'normal',
      title: 'Manutenção de Contábil — fechamento marcada para 05/12/2026',
      body: 'Trocar pasta térmica.',
      action: null,
      createdAt: minutesAgo(60 * 30),
      readAt: minutesAgo(60 * 29),
    },
  ];

  const filters = {
    status: 'all' as const,
    severity: undefined,
    topic: undefined,
    search: undefined,
    from: undefined,
    to: undefined,
  };

  const data = {
    recent: { items, total: 31 },
    items,
    filters,
    pagination: { page: 1, pageSize: 20, total: 31 },
  };

  const state = {
    isRecentLoading: false,
    isLoading: false,
    isFetching: false,
    error: null,
    hasFilters: false,
    isExpanded: false,
  };

  const actions = {
    onExpand: fn(),
    onCollapse: fn(),
    onFiltersChange: fn(),
    onClearFilters: fn(),
    onPageChange: fn(),
    onOpen: fn(),
    onMarkAllRead: fn(),
  };

  const { Story } = defineMeta({
    title: 'Components/AzuosNotificationHistoryView',
    component: NotificationHistoryView,
  });
</script>

<!-- A seção do perfil: as mais recentes e o "Ver todas". -->
<Story name="Default" args={{ data, state, actions }} />

<!-- A lista inteira aberta, com os filtros e a paginação. -->
<Story name="Expanded" args={{ data, state: { ...state, isExpanded: true }, actions }} />

<Story
  name="FilteredEmpty"
  args={{
    data: { ...data, items: [], filters: { ...filters, status: 'unread' as const } },
    state: { ...state, isExpanded: true, hasFilters: true },
    actions,
  }}
/>

<Story name="Empty" args={{ data: { ...data, recent: { items: [], total: 0 }, items: [] }, state, actions }} />

<Story name="Loading" args={{ data: { ...data, recent: { items: [], total: 0 } }, state: { ...state, isRecentLoading: true }, actions }} />

<Story name="Error" args={{ data, state: { ...state, isExpanded: true, error: 'Não consegui falar com o servidor.' }, actions }} />

<!-- Caso limite: uma só, numa coluna estreita. -->
<Story name="OneNarrow" args={{ data: { ...data, recent: { items: items.slice(0, 1), total: 1 } }, state, actions }}>
  {#snippet template(args)}
    <div class="w-80"><NotificationHistoryView {...args} /></div>
  {/snippet}
</Story>
