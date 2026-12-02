import { Module } from '@nestjs/common';

import { AuthModule } from '../../lib/auth/auth.module';
import { NotificationsController } from './controller/notifications.controller';
import { NotificationsRepository } from './repository/notifications.repository';
import { NotificationStreamService } from './service/notification-stream.service';
import { NotificationsService } from './service/notifications.service';
import { ReleaseNotifierService } from './service/release-notifier.service';

/**
 * As notificações: quem gera chama `NotificationsService.notify` (por isso ele é exportado); a
 * tela lê pelo sininho (avisada na hora pelo fluxo SSE) e escolhe o que notificar pelo perfil.
 *
 * O `AuthModule` traz a lista de acesso do admin-console: só recebe aviso quem tem acesso.
 */
@Module({
  imports: [AuthModule],
  controllers: [NotificationsController],
  /* O ouvinte do banco é um só por réplica: cada uma ouve o canal e empurra às pessoas dela. */
  providers: [
    NotificationsService,
    NotificationsRepository,
    NotificationStreamService,
    ReleaseNotifierService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
