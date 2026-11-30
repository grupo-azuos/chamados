import {
  type Notification,
  type NotificationInbox,
  type NotificationReadResult,
  type NotificationSettingList,
  type UpdateNotificationSettingsInput,
} from '@template/shared/schemas/notification.schema';

import { apiRequest } from './http-client';

/**
 * As notificações de quem está logado — nenhuma rota leva o id de alguém: o servidor sabe quem
 * é pela identidade. O "O que notificar" é do administrador (o servidor recusa os outros).
 */
export const notificationsApi = {
  inbox: () => apiRequest<NotificationInbox>('/notifications/inbox'),
  markRead: (id: string) =>
    apiRequest<Notification>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),
  markAllRead: () =>
    apiRequest<NotificationReadResult>('/notifications/read-all', { method: 'POST' }),
  settings: () => apiRequest<NotificationSettingList>('/notifications/settings'),
  saveSettings: (input: UpdateNotificationSettingsInput) =>
    apiRequest<NotificationSettingList>('/notifications/settings', { method: 'PUT', body: input }),
};
