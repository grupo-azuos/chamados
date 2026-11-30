<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type Notification } from '@template/shared/schemas/notification.schema';
  import { fn } from 'storybook/test';

  import NotificationCard from './azuos-notification-card.svelte';

  const NOW = new Date('2026-11-07T12:00:00.000Z');

  /* Notificação inventada. */
  const item: Notification = {
    id: '0196f3e8-0000-7000-8000-00000000a001',
    topic: 'ticket.assigned',
    severity: 'important',
    title: 'Chamado CH-0042 é seu',
    body: 'Impressora: a impressora da recepção não puxa papel.',
    action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
    createdAt: '2026-11-07T11:30:00.000Z',
    readAt: null,
  };

  const { Story } = defineMeta({
    title: 'Components/AzuosNotificationCard',
    component: NotificationCard,
  });
</script>

<Story name="Default" args={{ data: { notification: item, now: NOW }, actions: { onOpen: fn() } }} />

<Story name="Urgent" args={{ data: { notification: { ...item, severity: 'urgent', title: 'Servidor de arquivos fora do ar' }, now: NOW } }} />

<Story name="Read" args={{ data: { notification: { ...item, readAt: item.createdAt }, now: NOW }, actions: { onOpen: fn() } }} />

<Story name="Info" args={{ data: { notification: { ...item, severity: 'info', title: 'Versão 1.2.0 no ar' }, now: NOW } }} />

<!-- Caso limite: título e texto que não cabem numa coluna estreita. -->
<Story
  name="LongTextNarrow"
  args={{
    data: {
      notification: {
        ...item,
        title: 'Chamado CH-0042 é seu — impressora da recepção do segundo andar, bloco B',
        body: 'Bia Costa: a impressora da recepção do segundo andar não puxa papel desde ontem e já trocamos o toner duas vezes.',
      },
      now: NOW,
    },
  }}
>
  {#snippet template(args)}
    <div class="w-72"><NotificationCard {...args} /></div>
  {/snippet}
</Story>
