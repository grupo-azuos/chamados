import { Module } from '@nestjs/common';

import { AuthModule } from '../../lib/auth/auth.module';
import { NotificationsController } from './controller/notifications.controller';
import { NotificationsRepository } from './repository/notifications.repository';
import { NotificationsService } from './service/notifications.service';
import { ReleaseNotifierService } from './service/release-notifier.service';

/**
 * As notificações: quem gera chama `NotificationsService.notify` (por isso ele é exportado); a
 * tela lê pelo sininho e escolhe o que notificar pelo perfil.
 *
 * O `AuthModule` traz a lista de acesso do admin-console: só recebe aviso quem tem acesso.
 */
@Module({
  imports: [AuthModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsRepository, ReleaseNotifierService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
