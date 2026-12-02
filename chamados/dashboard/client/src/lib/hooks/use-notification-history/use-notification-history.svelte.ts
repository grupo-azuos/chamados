import {
  createMutation,
  createQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/svelte-query';
import {
  type Notification,
  type NotificationPage,
  type NotificationQuery,
} from '@template/shared/schemas/notification.schema';
import { derived, writable } from 'svelte/store';

import { goto } from '$app/navigation';
import { readError } from '$lib/api/http-client';
import { notificationsApi } from '$lib/api/notifications.api';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';

export type NotificationFilters = Pick<
  NotificationQuery,
  'status' | 'severity' | 'topic' | 'search' | 'from' | 'to'
>;

export const NOTIFICATION_PAGE_SIZE = 20;

/** Quantas a seção do perfil mostra: as mais recentes, sem filtro. */
export const PREVIEW_SIZE = 5;

/** O pedido do sininho ("Ver o histórico"): o perfil abre com a lista inteira na frente. */
export const HISTORY_SEARCH_PARAM = 'notifications';

export const NO_FILTERS: NotificationFilters = {
  status: 'all',
  severity: undefined,
  topic: undefined,
  search: undefined,
  from: undefined,
  to: undefined,
};

const RECENT_QUERY = { ...NO_FILTERS, page: 1, pageSize: PREVIEW_SIZE };

/** Há algum filtro valendo? */
export function hasFiltersOf(filters: NotificationFilters): boolean {
  return (Object.keys(NO_FILTERS) as (keyof NotificationFilters)[]).some(
    (key) => (filters[key] ?? undefined) !== NO_FILTERS[key],
  );
}

function pageOf(page: NotificationPage | undefined): { items: Notification[]; total: number } {
  return page ? { items: page.items, total: page.total } : { items: [], total: 0 };
}

/**
 * O HISTÓRICO DE NOTIFICAÇÕES do perfil — o do Paralegal, em Svelte. Uma seção da ficha com as
 * mais recentes (são muitas, e o perfil não é a tela delas); "Ver todas" abre um DIÁLOGO com a
 * lista inteira, paginada no servidor e com os filtros: situação, nível, assunto, texto e período.
 * Sem marcação.
 *
 * Duas perguntas separadas: o resumo é sempre o mesmo (as mais recentes, sem filtro) e fica certo
 * atrás do diálogo; a lista inteira só é pedida com o diálogo aberto.
 *
 * Mudar qualquer filtro volta à primeira página: ficar na página 7 de um recorte novo mostraria
 * uma lista vazia que não é verdade. Fechar o diálogo solta os filtros.
 */
export function useNotificationHistoryModel(input: { startExpanded?: boolean } = {}) {
  const queryClient = useQueryClient();
  const scope = writable({
    filters: { ...NO_FILTERS },
    page: 1,
    isExpanded: input.startExpanded ?? false,
  });
  /* O recorte de agora, para a tela: a mesma store que alimenta a consulta. */
  const now = mirrorStore(scope);

  const recent = mirrorStore(
    createQuery(
      writable({
        queryKey: ['notifications', 'history', RECENT_QUERY],
        queryFn: () => notificationsApi.page(RECENT_QUERY),
      }),
    ),
  );
  const history = mirrorStore(
    createQuery(
      derived(scope, ({ filters, page, isExpanded }) => {
        const query = { ...filters, page, pageSize: NOTIFICATION_PAGE_SIZE };

        return {
          queryKey: ['notifications', 'history', query],
          queryFn: () => notificationsApi.page(query),
          placeholderData: keepPreviousData,
          enabled: isExpanded,
        };
      }),
    ),
  );

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  const markRead = mirrorStore(
    createMutation({
      mutationFn: (id: string) => notificationsApi.markRead(id),
      onSettled: refresh,
    }),
  );
  const markAllRead = mirrorStore(
    createMutation({ mutationFn: () => notificationsApi.markAllRead(), onSettled: refresh }),
  );

  const resetFilters = () =>
    scope.update((value) => ({ ...value, filters: { ...NO_FILTERS }, page: 1 }));

  return {
    get data() {
      const full = pageOf(history.current.data);

      return {
        recent: pageOf(recent.current.data),
        items: full.items,
        filters: now.current.filters,
        pagination: { page: now.current.page, pageSize: NOTIFICATION_PAGE_SIZE, total: full.total },
      };
    },
    get state() {
      return {
        isRecentLoading: recent.current.isPending,
        isLoading: now.current.isExpanded && history.current.isPending,
        isFetching: history.current.isFetching,
        error:
          readError(history.current.error) ??
          readError(recent.current.error) ??
          readError(markAllRead.current.error),
        hasFilters: hasFiltersOf(now.current.filters),
        isExpanded: now.current.isExpanded,
      };
    },
    actions: {
      onExpand: () => scope.update((value) => ({ ...value, isExpanded: true })),
      onCollapse: () => scope.set({ filters: { ...NO_FILTERS }, page: 1, isExpanded: false }),
      onFiltersChange: (patch: Partial<NotificationFilters>) =>
        scope.update((value) => ({ ...value, filters: { ...value.filters, ...patch }, page: 1 })),
      onClearFilters: resetFilters,
      onPageChange: (page: number) => scope.update((value) => ({ ...value, page })),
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

export type NotificationHistoryModel = ReturnType<typeof useNotificationHistoryModel>;
