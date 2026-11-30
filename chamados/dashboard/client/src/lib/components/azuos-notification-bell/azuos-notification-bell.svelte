<!--
  @component
  O SININHO DA CASCA — quantas notificações não lidas a pessoa tem, e um clique abre a lista
  curta delas. É o mesmo do Paralegal, em Svelte.

  Cada linha leva à tela do assunto (e marca como lida). A lista vem na ordem de atenção (a
  urgente primeiro). O número passa de 99 como "99+": o selo não pode empurrar o menu.

  - `data`: as não lidas mais recentes e quantas são ao todo.
  - `ui.placement`: onde mora — no trilho (`rail`, só o ícone), na barra de uma coluna
    (`sidebar`, ícone e rótulo) ou no topo do conteúdo (`header`, celular e Central). A lista
    abre para o lado de dentro da tela.
  - `state`: carregando e o erro da leitura.
  - `actions`: abrir uma notificação, marcar todas como lidas e ir ao histórico (no perfil, onde
    estão as lidas e os filtros).
-->
<script lang="ts" module>
  import { type Notification } from '@template/shared/schemas/notification.schema';

  export type NotificationBellPlacement = 'rail' | 'sidebar' | 'header';

  export type AzuosNotificationBellProps = {
    data: { items: Notification[]; unread: number };
    ui?: { placement?: NotificationBellPlacement };
    state?: { isLoading?: boolean; error?: string | null };
    actions: {
      onOpen: (notification: Notification) => void;
      onMarkAllRead: () => void;
      onOpenHistory?: () => void;
    };
  };

  /** Quantas linhas o sininho mostra — o resto continua guardado. */
  export const BELL_VISIBLE = 8;

  const TRIGGER: Record<NotificationBellPlacement, string> = {
    rail: 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-sidebar-ring rounded-box flex size-9 shrink-0 items-center justify-center outline-hidden transition-colors focus-visible:ring-2 [&_svg]:size-5',
    sidebar:
      'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-sidebar-ring rounded-control flex h-12 w-full items-center gap-2 px-2 text-base outline-hidden transition-colors focus-visible:ring-2 [&_svg]:size-5 [&_svg]:shrink-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0',
    header:
      'text-foreground hover:bg-hover-veil focus-visible:ring-ring/50 control-icon-md rounded-control inline-flex items-center justify-center outline-none focus-visible:ring-[3px] [&_svg]:size-5',
  };
</script>

<script lang="ts">
  import Bell from '@lucide/svelte/icons/bell';
  import CheckCheck from '@lucide/svelte/icons/check-check';
  import History from '@lucide/svelte/icons/history';

  import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/azuos-popover/azuos-popover';
  import Zuzu from '$lib/components/azuos-zuzu/azuos-zuzu.svelte';
  import { cn } from '$lib/utils/cn';
  import { byAttention, notificationLook, timeAgo, unreadBadgeOf } from '$lib/utils/notification-style.util';

  /* `state` (o prop) precisa de outro nome aqui dentro: um binding local chamado `state` faz o
     compilador ler `$state(...)` como inscrição numa store `state`, em vez da rune. */
  let { data, ui, state: bellState, actions }: AzuosNotificationBellProps = $props();

  const placement = $derived(ui?.placement ?? 'header');
  /* Aberto ou fechado é estado visual do componente: abrir não busca nada. */
  let isOpen = $state(false);
  const badge = $derived(unreadBadgeOf(data.unread));
  const label = $derived(
    data.unread === 0
      ? 'Notificações'
      : `Notificações: ${data.unread} não lida${data.unread === 1 ? '' : 's'}`,
  );
  const visible = $derived(byAttention(data.items).slice(0, BELL_VISIBLE));
  const isSidebar = $derived(placement === 'sidebar');

  function open(notification: Notification): void {
    isOpen = false;
    actions.onOpen(notification);
  }

  function openHistory(): void {
    isOpen = false;
    actions.onOpenHistory?.();
  }
</script>

<Popover bind:open={isOpen}>
  <PopoverTrigger aria-label={label} title={placement === 'rail' ? label : undefined} class={cn('relative', TRIGGER[placement])}>
    <Bell aria-hidden="true" />
    {#if isSidebar}
      <span class="flex-1 truncate text-left group-data-[collapsible=icon]:hidden">Notificações</span>
    {/if}
    {#if badge}
      <span
        data-slot="notification-badge"
        class={cn(
          'bg-destructive text-destructive-foreground min-w-5 rounded-full px-1 text-center text-xs leading-5 font-bold tabular-nums',
          isSidebar ? 'group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:-top-1 group-data-[collapsible=icon]:-right-1' : 'absolute -top-1 -right-1',
        )}
      >{badge}</span>
    {/if}
  </PopoverTrigger>

  <PopoverContent
    side={placement === 'header' ? 'bottom' : 'right'}
    align="end"
    sideOffset={placement === 'header' ? 4 : 12}
    class="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0"
  >
    <header class="border-border flex items-center justify-between gap-2 border-b px-4 py-3">
      <span class="text-foreground text-sm font-semibold">Notificações</span>
      {#if data.unread > 0}
        <button
          type="button"
          onclick={actions.onMarkAllRead}
          class="text-muted-foreground hover:text-foreground rounded-control inline-flex items-center gap-1 text-xs font-medium"
        >
          <CheckCheck class="size-4" aria-hidden="true" />
          Marcar todas como lidas
        </button>
      {/if}
    </header>

    {#if bellState?.error}
      <p role="alert" class="text-destructive px-4 py-6 text-center text-sm font-medium">{bellState.error}</p>
    {:else if bellState?.isLoading}
      <p class="text-muted-foreground px-4 py-6 text-center text-sm">Carregando…</p>
    {:else if visible.length === 0}
      <div class="flex flex-col items-center gap-2 px-4 py-6 text-center">
        <Zuzu data={{ pose: 'sleeping' }} ui={{ size: 72 }} />
        <p class="text-foreground text-sm font-medium">Nada novo por aqui.</p>
        <p class="text-muted-foreground text-xs">Quando algo pedir você, aparece neste sininho.</p>
      </div>
    {:else}
      <ul class="max-h-[60vh] overflow-y-auto p-1">
        {#each visible as item (item.id)}
          {@const look = notificationLook(item.severity)}
          {@const Icon = look.icon}
          <li>
            <button
              type="button"
              onclick={() => open(item)}
              class="hover:bg-hover-veil focus-visible:ring-ring/50 rounded-control flex w-full items-start gap-3 px-3 py-2.5 text-left outline-none focus-visible:ring-[3px]"
            >
              <span class={cn('rounded-icon flex size-8 shrink-0 items-center justify-center', look.tone.dot)} aria-hidden="true">
                <Icon class="size-4" />
              </span>
              <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="text-foreground line-clamp-2 text-sm font-semibold">{item.title}</span>
                <span class="text-muted-foreground line-clamp-2 text-xs">{item.body}</span>
                <span class="text-muted-foreground text-xs">
                  <span class="sr-only">{look.label}, </span>{timeAgo(item.createdAt)}
                </span>
              </span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    {#if actions.onOpenHistory}
      <footer class="border-border border-t p-1">
        <button
          type="button"
          onclick={openHistory}
          class="text-foreground hover:bg-hover-veil rounded-control flex w-full items-center justify-center gap-2 py-2 text-sm font-medium"
        >
          <History class="size-4" aria-hidden="true" />
          Ver o histórico
        </button>
      </footer>
    {/if}
  </PopoverContent>
</Popover>
