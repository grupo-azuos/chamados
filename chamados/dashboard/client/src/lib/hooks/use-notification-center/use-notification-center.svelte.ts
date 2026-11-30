import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import { type Notification } from '@template/shared/schemas/notification.schema';
import { writable } from 'svelte/store';

import { goto } from '$app/navigation';
import { readError } from '$lib/api/http-client';
import { notificationsApi } from '$lib/api/notifications.api';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';

/** A chave de tudo que é notificação: marcar como lida relê o sininho e o que vier depois. */
export const NOTIFICATIONS_KEY = ['notifications'] as const;

const INBOX_KEY = [...NOTIFICATIONS_KEY, 'inbox'] as const;

/**
 * De quanto em quanto tempo o sininho se relê sozinho. Não há aviso em tempo real (SSE) aqui: a
 * caixa é relida a cada minuto e toda vez que a pessoa volta para a aba — o que chega aparece
 * em até um minuto, sem conexão aberta para cada pessoa.
 */
export const INBOX_REFRESH_MS = 60_000;

/**
 * A CENTRAL DE NOTIFICAÇÕES de quem está logado — o sininho da casca (no painel e na Central).
 * Sem marcação: a casca desenha.
 *
 * Abrir uma notificação marca como lida (só a primeira leitura conta) e leva à tela do assunto.
 * "Marcar todas como lidas" esvazia o número de uma vez.
 */
export function useNotificationCenterModel() {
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
  const markAllRead = mirrorStore(
    createMutation({ mutationFn: () => notificationsApi.markAllRead(), onSettled: refresh }),
  );

  return {
    get data() {
      return {
        items: inbox.current.data?.items ?? [],
        unread: inbox.current.data?.unread ?? 0,
      };
    },
    get state() {
      return {
        isLoading: inbox.current.isPending,
        error: readError(inbox.current.error) ?? readError(markAllRead.current.error),
      };
    },
    actions: {
      onOpen: (notification: Notification) => {
        if (!notification.readAt) markRead.current.mutate(notification.id);
        if (notification.action) void goto(notification.action.to);
      },
      onMarkAllRead: () => {
        if (!markAllRead.current.isPending) markAllRead.current.mutate();
      },
    },
  };
}
