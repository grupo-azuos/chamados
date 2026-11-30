import { describe, expect, it } from 'vitest';

import { NOTIFICATION_CATALOG } from './notification-catalog';
import {
  NOTIFICATION_CATALOG_PATH,
  publishedNotificationCatalog,
  publishedNotificationCatalogSchema,
} from './notification-catalog.schema';
import { NOTIFICATION_TOPIC_KEYS } from './notification.schema';

describe('publishedNotificationCatalog', () => {
  // feliz
  it('publishes every event of the list, in the admin-console contract shape', () => {
    const catalog = publishedNotificationCatalog();

    expect(catalog.data.events.map((event) => event.key)).toEqual(
      Object.keys(NOTIFICATION_CATALOG),
    );
    expect(catalog.data.events).toContainEqual({
      key: 'system.release',
      label: 'Versão nova do sistema',
      description: 'O sistema foi atualizado — o que mudou.',
      severity: 'info',
    });
    expect(publishedNotificationCatalogSchema.safeParse(catalog).success).toBe(true);
  });

  // feliz
  it('publishes the ticket and maintenance events the system really fires', () => {
    expect(publishedNotificationCatalog().data.events.map((event) => event.key)).toEqual([
      'ticket.opened',
      'ticket.assigned',
      'ticket.status-changed',
      'ticket.commented',
      'ticket.closed',
      'maintenance.scheduled',
      'maintenance.done',
      'system.release',
    ]);
  });

  // feliz
  it('is the same list the profile "O que notificar" shows', () => {
    expect(NOTIFICATION_TOPIC_KEYS).toEqual(Object.keys(NOTIFICATION_CATALOG));
    expect(NOTIFICATION_CATALOG_PATH).toBe('/api/v1/internal/notification-catalog');
  });

  // triste
  it('refuses a key outside the lowercase-dot design and an unknown level', () => {
    expect(() =>
      publishedNotificationCatalog({
        TicketDone: { label: 'Chamado concluído', description: '', severity: 'normal' },
      }),
    ).toThrow();
    expect(() =>
      publishedNotificationCatalog({
        'ticket.done': { label: 'Chamado concluído', description: '', severity: 'loud' },
      }),
    ).toThrow();
  });

  // triste
  it('refuses a catalog with the same key twice', () => {
    const event = { key: 'ticket.done', label: 'Chamado', description: '', severity: 'normal' };

    expect(
      publishedNotificationCatalogSchema.safeParse({ data: { events: [event, event] } }).success,
    ).toBe(false);
  });
});
