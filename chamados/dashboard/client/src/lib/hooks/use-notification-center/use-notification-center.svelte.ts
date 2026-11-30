import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import {
  type Notification,
  type NotificationSeverity,
} from '@template/shared/schemas/notification.schema';
import { untrack } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { toast } from 'svelte-sonner';
import { writable } from 'svelte/store';

import { goto } from '$app/navigation';
import { readError } from '$lib/api/http-client';
import { notificationsApi } from '$lib/api/notifications.api';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { isEntryDue, markEntrySeen, todayInBrasilia } from '$lib/utils/notification-entry.util';
import { byAttention, notificationLook } from '$lib/utils/notification-style.util';

/** A chave de tudo que é notificação: marcar como lida relê o sininho, o histórico e o resto. */
export const NOTIFICATIONS_KEY = ['notifications'] as const;

const INBOX_KEY = [...NOTIFICATIONS_KEY, 'inbox'] as const;

/**
 * A REDE DE SEGURANÇA do tempo real: o servidor avisa na hora (SSE), mas se o fluxo cair (proxy,
 * rede, réplica reiniciando) a caixa ainda é relida a cada minuto e quando a pessoa volta à aba.
 */
export const INBOX_REFRESH_MS = 60_000;

/** Os níveis que abrem o diálogo de entrada; o resto fica no sininho e chega como aviso. */
const ENTRY_SEVERITIES: readonly NotificationSeverity[] = ['urgent', 'important'];

/**
 * A cara do aviso flutuante de notificação: o azul escuro da marca, igual ao diálogo, com o texto
 * claro e a ação no amarelo de destaque. Só este aviso é azul — os de "salvo" seguem os do tema.
 * O `!` vence as cores que o Sonner põe por conta própria.
 */
export const NOTIFICATION_TOAST_CLASSES = {
  toast: '!border-0 !bg-brand-blue-900 !text-on-dark !shadow-card',
  title: '!font-semibold !text-on-dark',
  description: '!text-on-dark/80',
  actionButton: '!bg-accent-hero !font-semibold !text-accent-hero-foreground',
  closeButton: '!border-0 !bg-brand-blue-800 !text-on-dark',
};

/** Quanto a urgente fica na tela — o triplo do aviso comum, para não passar despercebida. */
export const URGENT_TOAST_DURATION_MS = 15_000;

/** O que entra no diálogo: as urgentes e importantes, na ordem de atenção. */
export function entryItemsOf(items: readonly Notification[]): Notification[] {
  return byAttention(items.filter((item) => ENTRY_SEVERITIES.includes(item.severity)));
}

/**
 * A CENTRAL DE NOTIFICAÇÕES de quem está logado — o sininho, o diálogo de entrada, o aviso
 * flutuante e o tempo real. É a do Paralegal, em Svelte. Sem marcação.
 *
 * - AO ENTRAR (sessão nova do navegador ou primeiro acesso do dia, `notification-entry.util`): se
 *   há urgentes ou importantes não lidas, o diálogo abre com elas, a urgente primeiro. O conjunto é
 *   CONGELADO na abertura: marcar uma como lida não a tira da frente de quem está lendo. F5 e aba
 *   nova no mesmo dia não abrem de novo — as não lidas seguem no sininho.
 * - COM O SISTEMA ABERTO: o servidor avisa (SSE) e a caixa é relida. Toda notificação nova, de
 *   qualquer nível, chega como AVISO FLUTUANTE; a urgente fica mais tempo e também abre o
 *   diálogo — ela não pode esperar o próximo acesso.
 * - Abrir uma notificação marca como lida e leva à tela do assunto.
 */
export function useNotificationCenterModel(input: { userId: string; historyHref: string }) {
  const queryClient = useQueryClient();

  const inbox = mirrorStore(
    createQuery(
      writable({
        queryKey: INBOX_KEY,
        queryFn: notificationsApi.inbox,
        refetchInterval: INBOX_REFRESH_MS,
        refetchOnWindowFocus: true,
      }),
    ),
  );

  const refresh = () => void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
  const markRead = mirrorStore(
    createMutation({
      /* Função própria: a biblioteca passa um segundo argumento de contexto à `mutationFn`. */
      mutationFn: (id: string) => notificationsApi.markRead(id),
      onSettled: refresh,
    }),
  );
  const markManyRead = mirrorStore(
    createMutation({
      mutationFn: (ids: string[]) => notificationsApi.markManyRead(ids),
      onSettled: refresh,
    }),
  );
  const markAllRead = mirrorStore(
    createMutation({ mutationFn: () => notificationsApi.markAllRead(), onSettled: refresh }),
  );

  let dialogItems = $state<Notification[]>([]);
  /* O que já se viu da caixa. Nada na tela depende dela; é `SvelteSet` só pela regra do lint. */
  let known: SvelteSet<string> | null = null;

  function openNotification(notification: Notification): void {
    if (!notification.readAt) markRead.current.mutate(notification.id);
    dialogItems = [];
    if (notification.action) void goto(notification.action.to);
  }

  /** O aviso flutuante da notificação nova: o nível no título, o texto embaixo e a ação. */
  function announce(notification: Notification): void {
    const look = notificationLook(notification.severity);

    toast(`${look.label} · ${notification.title}`, {
      id: notification.id,
      description: notification.body,
      classes: NOTIFICATION_TOAST_CLASSES,
      ...(notification.severity === 'urgent' ? { duration: URGENT_TOAST_DURATION_MS } : {}),
      action: notification.action
        ? { label: notification.action.label, onClick: () => openNotification(notification) }
        : undefined,
    });
  }

  /* A primeira caixa decide o diálogo de entrada; as seguintes só separam o que chegou de novo. */
  function receive(items: readonly Notification[]): void {
    if (known === null) {
      known = new SvelteSet(items.map((item) => item.id));
      const today = todayInBrasilia();
      const entry = entryItemsOf(items);
      if (entry.length > 0 && isEntryDue(input.userId, today)) dialogItems = entry;
      /* Conta como entrada vista mesmo sem nada a mostrar: o primeiro acesso do dia já passou. */
      markEntrySeen(input.userId, today);
      return;
    }

    const seen = known;
    const arrived = items.filter((item) => !seen.has(item.id));
    for (const item of arrived) {
      seen.add(item.id);
      announce(item);
    }
    const urgent = arrived.filter((item) => item.severity === 'urgent');
    if (urgent.length > 0) dialogItems = entryItemsOf([...dialogItems, ...urgent]);
  }

  $effect(() => {
    const items = inbox.current.data?.items;
    if (items) untrack(() => receive(items));
  });

  /* O TEMPO REAL: cada sinal do servidor relê a caixa. O `EventSource` reconecta sozinho quando a
     conexão cai; onde ele não existe (testes antigos, navegador sem suporte), sobra o releio. */
  $effect(() => {
    if (typeof EventSource === 'undefined') return;
    const source = new EventSource(notificationsApi.streamUrl(), { withCredentials: true });
    source.addEventListener('notification', refresh);

    return () => source.close();
  });

  return {
    get data() {
      return {
        items: inbox.current.data?.items ?? [],
        unread: inbox.current.data?.unread ?? 0,
        dialogItems,
      };
    },
    get state() {
      return {
        isLoading: inbox.current.isPending,
        error:
          readError(inbox.current.error) ??
          readError(markRead.current.error) ??
          readError(markAllRead.current.error),
        isDialogOpen: dialogItems.length > 0,
      };
    },
    actions: {
      onOpen: openNotification,
      onMarkRead: (ids: string[]) => {
        if (ids.length > 0) markManyRead.current.mutate(ids);
      },
      onMarkAllRead: () => {
        if (!markAllRead.current.isPending) markAllRead.current.mutate();
      },
      onCloseDialog: () => {
        dialogItems = [];
      },
      onOpenHistory: () => void goto(input.historyHref),
    },
  };
}
