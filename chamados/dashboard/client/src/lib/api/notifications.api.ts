import {
  type Notification,
  type NotificationInbox,
  type NotificationPage,
  type NotificationQuery,
  type NotificationReadResult,
  type NotificationSettingList,
  type UpdateNotificationSettingsInput,
} from '@template/shared/schemas/notification.schema';

import { apiRequest, apiUrl } from './http-client';

/**
 * As notificações de quem está logado — nenhuma rota leva o id de alguém: o servidor sabe quem
 * é pela identidade. O "O que notificar" é do administrador (o servidor recusa os outros).
 */
export const notificationsApi = {
  inbox: () => apiRequest<NotificationInbox>('/notifications/inbox'),
  /** O histórico paginado, com os filtros do perfil. */
  page: (query: Partial<NotificationQuery>) =>
    apiRequest<NotificationPage>('/notifications', {
      query: {
        page: query.page,
        pageSize: query.pageSize,
        status: query.status,
        severity: query.severity,
        topic: query.topic,
        search: query.search,
        from: query.from,
        to: query.to,
      },
    }),
  /** As que o diálogo de entrada mostrou, numa gravação só. */
  markManyRead: (ids: readonly string[]) =>
    apiRequest<NotificationReadResult>('/notifications/read', {
      method: 'POST',
      body: { ids: [...ids] },
    }),
  markRead: (id: string) =>
    apiRequest<Notification>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),
  markAllRead: () =>
    apiRequest<NotificationReadResult>('/notifications/read-all', { method: 'POST' }),
  settings: () => apiRequest<NotificationSettingList>('/notifications/settings'),
  saveSettings: (input: UpdateNotificationSettingsInput) =>
    apiRequest<NotificationSettingList>('/notifications/settings', { method: 'PUT', body: input }),
  /** O fluxo em tempo real (SSE). O navegador reconecta sozinho quando cai. */
  streamUrl: () => apiUrl('/notifications/stream'),
};
