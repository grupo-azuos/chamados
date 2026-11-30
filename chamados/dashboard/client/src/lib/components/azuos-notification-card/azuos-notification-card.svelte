<!--
  @component
  UMA NOTIFICAÇÃO — a mesma leitura no diálogo de entrada e no histórico do perfil. É a do
  Paralegal, em Svelte.

  A linha mostra o ícone cheio no tom do nível, o título (em negrito enquanto não lida), quando
  chegou, o texto e a pílula do nível. A bolinha à direita diz "não lida". O nível se lê pela cor
  do ícone e pela pílula, nunca por borda colorida.

  Com `actions.onOpen`, a linha inteira é o botão que abre o assunto; sem ele (a urgente no
  diálogo, que se lê ali mesmo), é só leitura.

  - `data`: a notificação e o "agora" (para o teste e a story não dependerem do relógio).
  - `ui.className`: classe extra da linha.
  - `actions.onOpen`: abrir a notificação.
-->
<script lang="ts" module>
  import { type Notification } from '@template/shared/schemas/notification.schema';

  export type AzuosNotificationCardProps = {
    data: { notification: Notification; now?: Date };
    ui?: { className?: string };
    actions?: { onOpen?: (notification: Notification) => void };
  };
</script>

<script lang="ts">
  import { cardToneVeilOf } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';
  import { notificationLook, timeAgo } from '$lib/utils/notification-style.util';

  let { data, ui, actions }: AzuosNotificationCardProps = $props();

  const notification = $derived(data.notification);
  const look = $derived(notificationLook(notification.severity));
  const Icon = $derived(look.icon);
  const isUnread = $derived(notification.readAt === null);
  const onOpen = $derived(actions?.onOpen);
  const ROW = 'flex w-full items-start gap-3 px-3 py-2.5 text-left';
</script>

{#snippet content()}
  <span class={cn('rounded-icon flex size-8 shrink-0 items-center justify-center', look.tone.dot)}>
    <Icon class="size-4" aria-hidden="true" />
  </span>
  <span class="min-w-0 flex-1">
    <span class="flex items-baseline justify-between gap-2">
      <span class={cn('text-foreground truncate text-sm', isUnread ? 'font-semibold' : 'font-medium')}>
        {notification.title}
      </span>
      <span class="text-muted-foreground shrink-0 text-xs">{timeAgo(notification.createdAt, data.now)}</span>
    </span>
    <span class="text-muted-foreground line-clamp-2 block text-xs">{notification.body}</span>
    <!-- O nível em pílula: o tom a 16% por baixo e o texto do tema por cima, legível no claro e no escuro. -->
    <span
      data-slot="notification-level"
      class="rounded-chip text-foreground mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-semibold"
      style:background-color={cardToneVeilOf(look.hue)}
    >
      <span aria-hidden="true" class={cn('size-1.5 rounded-full', look.tone.swatch)}></span>
      {look.label}
    </span>
  </span>
  {#if isUnread}
    <span class={cn('mt-1.5 size-2 shrink-0 rounded-full', look.tone.swatch)}>
      <span class="sr-only">Não lida</span>
    </span>
  {/if}
{/snippet}

{#if onOpen}
  <button
    type="button"
    onclick={() => onOpen(notification)}
    class={cn(
      ROW,
      'hover:bg-hover-veil focus-visible:ring-ring/50 transition-colors outline-none focus-visible:ring-[3px]',
      ui?.className,
    )}
  >
    {@render content()}
  </button>
{:else}
  <article class={cn(ROW, ui?.className)}>
    {@render content()}
  </article>
{/if}
