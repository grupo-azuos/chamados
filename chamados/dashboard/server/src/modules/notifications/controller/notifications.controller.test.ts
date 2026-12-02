import { notificationQuerySchema } from '@template/shared/schemas/notification.schema';
import { firstValueFrom, take, toArray } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { ANY_MODULE } from '../../../lib/auth/module-context.decorator';
import { type RequestUser } from '../../../lib/auth/request-user.type';
import { REQUIRED_ROLES } from '../../../lib/auth/roles.decorator';
import { SKIP_HISTORY } from '../../history/interceptor/skip-history.decorator';
import { NotificationStreamService } from '../service/notification-stream.service';
import { type NotificationsService } from '../service/notifications.service';
import { NotificationsController } from './notifications.controller';

const ana: RequestUser = { id: 'ana-id', email: 'ana@exemplo.test', name: 'Ana', role: 'admin' };

/* O controller só compõe: identidade + corpo vão para o service, e a resposta volta no
   formato do contrato. Quem pode o quê mora no service, e é testado lá. */
function controllerWith() {
  const service = {
    page: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 }),
    inbox: vi.fn().mockResolvedValue({ items: [], unread: 0 }),
    markRead: vi.fn().mockResolvedValue({ id: 'n1' }),
    markManyRead: vi.fn().mockResolvedValue(2),
    markAllRead: vi.fn().mockResolvedValue(5),
    settings: vi.fn().mockResolvedValue([]),
    saveSettings: vi.fn().mockResolvedValue([]),
  };

  const stream = new NotificationStreamService({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://u:p@banco.exemplo:5432/chamados',
  });

  return {
    service,
    stream,
    controller: new NotificationsController(service as unknown as NotificationsService, stream),
  };
}

describe('NotificationsController', () => {
  // feliz
  it('reads, marks and chooses through the service, always with the logged-in person', async () => {
    const { service, controller } = controllerWith();
    const query = notificationQuerySchema.parse({ status: 'unread' });

    await expect(controller.page(ana, query)).resolves.toMatchObject({ total: 0 });
    await expect(controller.inbox(ana)).resolves.toEqual({ items: [], unread: 0 });
    await expect(controller.markRead(ana, 'n1')).resolves.toEqual({ id: 'n1' });
    await expect(controller.markManyRead(ana, { ids: ['n1'] })).resolves.toEqual({ updated: 2 });
    await expect(controller.markAllRead(ana)).resolves.toEqual({ updated: 5 });
    await expect(controller.settings(ana)).resolves.toEqual({ items: [] });
    await expect(controller.saveSettings(ana, { settings: [] })).resolves.toEqual({ items: [] });
    expect(service.page).toHaveBeenCalledWith(ana, query);
    expect(service.markManyRead).toHaveBeenCalledWith(ana, ['n1']);
  });

  // triste
  it('keeps the choice of what to notify for the administrator, and reading out of the history', () => {
    const proto = NotificationsController.prototype;

    expect(Reflect.getMetadata(REQUIRED_ROLES, proto.settings)).toEqual(['admin']);
    expect(Reflect.getMetadata(REQUIRED_ROLES, proto.saveSettings)).toEqual(['admin']);
    expect(Reflect.getMetadata(ANY_MODULE, NotificationsController)).toBe(true);
    for (const handler of [proto.markRead, proto.markManyRead, proto.markAllRead]) {
      expect(Reflect.getMetadata(SKIP_HISTORY, handler)).toBe(true);
    }
    /* A escolha do que notificar muda dado de todos: ela fica no histórico. */
    expect(Reflect.getMetadata(SKIP_HISTORY, proto.saveSettings)).toBeUndefined();
  });

  // triste
  it('streams only to the notification owner, not to others', async () => {
    const { stream, controller } = controllerWith();
    const events = firstValueFrom(controller.streamOf(ana).pipe(take(1), toArray()));

    stream.announce('bia-id');
    stream.announce('ana-id');

    await expect(events).resolves.toEqual([
      { type: 'notification', data: { type: 'notification' } },
    ]);
  });
});
