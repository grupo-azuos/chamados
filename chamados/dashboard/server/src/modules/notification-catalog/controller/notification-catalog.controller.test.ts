import { GUARDS_METADATA } from '@nestjs/common/constants';
import { publishedNotificationCatalogSchema } from '@template/shared/schemas/notification-catalog.schema';
import { describe, expect, it } from 'vitest';

import { AdminConsoleMachineGuard } from '../../../lib/auth/admin-console-machine.guard';
import { IS_PUBLIC } from '../../../lib/auth/public.decorator';
import { NotificationCatalogService } from '../service/notification-catalog.service';
import { NotificationCatalogController } from './notification-catalog.controller';

describe('NotificationCatalogController.catalog', () => {
  // feliz
  it('answers the catalog in the shape the admin-console checks', () => {
    const answer = new NotificationCatalogController(new NotificationCatalogService()).catalog();

    expect(publishedNotificationCatalogSchema.safeParse(answer).success).toBe(true);
    expect(answer.data.events.map((event) => event.key)).toContain('ticket.opened');
  });

  // triste
  it('is never open: the route carries the admin-console machine guard', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      NotificationCatalogController.prototype.catalog,
    ) as unknown[];

    expect(guards).toContain(AdminConsoleMachineGuard);
    /* Sem pessoa para o `RolesGuard` global conferir: só o guard de máquina decide. */
    expect(Reflect.getMetadata(IS_PUBLIC, NotificationCatalogController.prototype.catalog)).toBe(
      true,
    );
  });
});
