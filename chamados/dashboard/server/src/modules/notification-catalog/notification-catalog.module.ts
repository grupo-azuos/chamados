import { Module } from '@nestjs/common';

import { AdminConsoleMachineGuard } from '../../lib/auth/admin-console-machine.guard';
import { NotificationCatalogController } from './controller/notification-catalog.controller';
import { NotificationCatalogService } from './service/notification-catalog.service';

/**
 * O CATÁLOGO DE NOTIFICAÇÕES — o que este sistema sabe avisar, publicado para o admin-console.
 *
 * Módulo CANÔNICO: igual em todo sistema da casa, copiado como está. O que cada sistema muda é
 * só a lista em `shared/src/schemas/notification-catalog.ts`.
 */
@Module({
  controllers: [NotificationCatalogController],
  providers: [NotificationCatalogService, AdminConsoleMachineGuard],
})
export class NotificationCatalogModule {}
