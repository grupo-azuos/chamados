<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type Notification } from '@template/shared/schemas/notification.schema';

  import NotificationBell from './azuos-notification-bell.svelte';

  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

  /* Notificações inventadas, uma de cada nível. */
  const items: Notification[] = [
    {
      id: '0196f3e8-0000-7000-8000-00000000a001',
      topic: 'ticket.assigned',
      severity: 'important',
      title: 'Chamado CH-0042 é seu',
      body: 'Impressora: a impressora da recepção não puxa papel.',
      action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
      createdAt: minutesAgo(5),
      readAt: null,
    },
    {
      id: '0196f3e8-0000-7000-8000-00000000a002',
      topic: 'ticket.commented',
      severity: 'normal',
      title: 'Nova resposta no chamado CH-0039',
      body: 'Bia Costa: o cabo novo já chegou, pode vir instalar.',
      action: { label: 'Abrir o chamado', to: '/infra/tickets/39' },
      createdAt: minutesAgo(90),
      readAt: null,
    },
    {
      id: '0196f3e8-0000-7000-8000-00000000a003',
      topic: 'system.release',
      severity: 'info',
      title: 'Versão 1.2.0 no ar',
      body: 'O sistema foi atualizado. Se algo parecer diferente, é novidade — não erro.',
      action: null,
      createdAt: minutesAgo(60 * 26),
      readAt: null,
    },
  ];

  const actions = { onOpen: () => {}, onMarkAllRead: () => {}, onOpenHistory: () => {} };

  const { Story } = defineMeta({
    title: 'Components/AzuosNotificationBell',
    component: NotificationBell,
  });
</script>

<Story name="Default" args={{ data: { items, unread: items.length }, actions }} />

<!-- No trilho azul da casca de duas colunas: só o ícone e o selo. -->
<Story name="Rail" args={{ data: { items, unread: items.length }, ui: { placement: 'rail' }, actions }}>
  {#snippet template(args)}
    <div class="bg-sidebar-rail inline-flex p-2"><NotificationBell {...args} /></div>
  {/snippet}
</Story>

<!-- Na barra de uma coluna: ícone, rótulo e o selo à direita. -->
<Story name="Sidebar" args={{ data: { items, unread: items.length }, ui: { placement: 'sidebar' }, actions }}>
  {#snippet template(args)}
    <div class="bg-sidebar w-64 p-2"><NotificationBell {...args} /></div>
  {/snippet}
</Story>

<Story name="Empty" args={{ data: { items: [], unread: 0 }, actions }} />

<Story name="Loading" args={{ data: { items: [], unread: 0 }, state: { isLoading: true }, actions }} />

<Story
  name="Error"
  args={{ data: { items: [], unread: 0 }, state: { error: 'Não consegui falar com o servidor.' }, actions }}
/>

<!-- Caso limite: muitas não lidas e um título que não cabe numa linha. -->
<Story
  name="ManyUnreadLongTitle"
  args={{
    data: {
      items: [{ ...items[0]!, title: 'Chamado CH-0042 é seu — impressora da recepção do segundo andar, bloco B, sem papel' }],
      unread: 140,
    },
    actions,
  }}
/>

<!-- Sem o caminho do histórico: o rodapé some. -->
<Story name="WithoutHistory" args={{ data: { items, unread: items.length }, actions: { onOpen: () => {}, onMarkAllRead: () => {} } }} />
