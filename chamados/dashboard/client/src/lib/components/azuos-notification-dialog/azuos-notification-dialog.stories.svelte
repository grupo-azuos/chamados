<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type Notification } from '@template/shared/schemas/notification.schema';
  import { fn } from 'storybook/test';

  import NotificationDialog from './azuos-notification-dialog.svelte';

  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

  /* Notificações inventadas, uma de cada nível. */
  const important: Notification = {
    id: '0196f3e8-0000-7000-8000-00000000a001',
    topic: 'ticket.assigned',
    severity: 'important',
    title: 'Chamado CH-0042 é seu',
    body: 'Impressora: a impressora da recepção não puxa papel.',
    action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
    createdAt: minutesAgo(10),
    readAt: null,
  };
  const normal: Notification = {
    ...important,
    id: '0196f3e8-0000-7000-8000-00000000a002',
    topic: 'ticket.commented',
    severity: 'normal',
    title: 'Nova resposta no chamado CH-0039',
    body: 'Bia Costa: o cabo novo já chegou, pode vir instalar.',
    createdAt: minutesAgo(90),
  };
  const info: Notification = {
    ...important,
    id: '0196f3e8-0000-7000-8000-00000000a003',
    topic: 'system.release',
    severity: 'info',
    title: 'Versão 1.2.0 no ar',
    body: 'O sistema foi atualizado. Se algo parecer diferente, é novidade — não erro.',
    action: null,
    createdAt: minutesAgo(60 * 20),
  };
  const urgent: Notification = {
    ...important,
    id: '0196f3e8-0000-7000-8000-00000000a0ff',
    severity: 'urgent',
    title: 'Chamado CH-0050: servidor de arquivos fora do ar',
    body: 'Ninguém do financeiro consegue abrir as planilhas.',
    createdAt: minutesAgo(2),
  };

  const actions = { onOpen: fn(), onMarkRead: fn(), onClose: fn() };

  const { Story } = defineMeta({
    title: 'Components/AzuosNotificationDialog',
    component: NotificationDialog,
    parameters: { layout: 'fullscreen' },
  });
</script>

<!-- Sem urgente: "Li todas", X, Esc e clique fora marcam todas como lidas. -->
<Story name="Default" args={{ data: { items: [important, normal, info] }, state: { isOpen: true }, actions }} />

<!-- Com urgente: o Zuzu de alerta, sem X, e o "Li e entendi" que espera a barra encher. -->
<Story name="WithUrgent" args={{ data: { items: [urgent, important, normal] }, state: { isOpen: true }, actions }} />

<Story name="OneOnly" args={{ data: { items: [important] }, state: { isOpen: true }, actions }} />

<!-- Fechado: nada na tela. -->
<Story name="Closed" args={{ data: { items: [important] }, state: { isOpen: false }, actions }} />

<!-- Caso limite: muitas da mesma, para a lista rolar com o título do grupo preso. -->
<Story
  name="ManyToScroll"
  args={{
    data: {
      items: Array.from({ length: 14 }, (_, index) => ({
        ...normal,
        id: `0196f3e8-0000-7000-8000-0000000001${String(index).padStart(2, '0')}`,
        title: `Nova resposta no chamado CH-${String(100 + index).padStart(4, '0')}`,
      })),
    },
    state: { isOpen: true },
    actions,
  }}
/>
