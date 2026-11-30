import { TasksModule } from '../tasks/tasks.module';
import { Module } from '@nestjs/common';

import { TicketAttachmentsController } from './controller/ticket-attachments.controller';
import { TicketHistoriesController } from './controller/ticket-histories.controller';
import { TicketServiceOrdersController } from './controller/ticket-service-orders.controller';
import { TicketStockItemsController } from './controller/ticket-stock-items.controller';
import { TicketsController } from './controller/tickets.controller';
import { TicketServiceOrdersRepository } from './repository/ticket-service-orders.repository';
import { TicketServiceOrdersService } from './service/ticket-service-orders.service';
import { TicketAttachmentsRepository } from './repository/ticket-attachments.repository';
import { TicketRemovedController } from './controller/ticket-removed.controller';
import { TicketRemovedService } from './service/ticket-removed.service';
import { TicketHistoriesRepository } from './repository/ticket-histories.repository';
import { TicketsRepository } from './repository/tickets.repository';
import { TicketWatchersRepository } from './repository/ticket-watchers.repository';
import { TicketRelationsRepository } from './repository/ticket-relations.repository';
import { TicketRelationsService } from './service/ticket-relations.service';
import { TicketProblemTypesRepository } from './repository/ticket-problem-types.repository';
import { TicketStockItemsRepository } from './repository/ticket-stock-items.repository';
import { TicketComputersRepository } from './repository/ticket-computers.repository';
import { TicketAccessService } from './service/ticket-access.service';
import { TicketAttachmentsService } from './service/ticket-attachments.service';
import { TicketHistoriesService } from './service/ticket-histories.service';
import { TicketPeopleService } from './service/ticket-people.service';
import { TicketsService } from './service/tickets.service';
import { TicketProblemTypesService } from './service/ticket-problem-types.service';
import { TicketStockItemsService } from './service/ticket-stock-items.service';

import { AuthModule } from '../../lib/auth/auth.module';
import { RolesModule } from '../roles/roles.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { TicketAssigneesService } from './service/ticket-assignees.service';
import { TicketWhatsappNotifierService } from './service/ticket-whatsapp-notifier.service';
import { TicketNotificationsService } from './service/ticket-notifications.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { SoftwareProjectsModule } from '../software-projects/software-projects.module';

/**
 * O índice da pasta: é o único arquivo fora das subpastas, e aponta para todo o resto.
 * Módulo novo precisa ser registrado em `app.module.ts`.
 */
@Module({
  /* `AuthModule` dá o diretório de usuários, de onde sai quem pode ser responsável;
     `NotificationsModule`, o sininho de quem é do chamado. */
  imports: [
    SoftwareProjectsModule,
    AuthModule,
    RolesModule,
    WhatsappModule,
    TasksModule,
    NotificationsModule,
  ],
  controllers: [
    TicketServiceOrdersController,
    TicketsController,
    TicketAttachmentsController,
    TicketHistoriesController,
    TicketStockItemsController,
    TicketRemovedController,
  ],
  providers: [
    TicketServiceOrdersService,
    TicketServiceOrdersRepository,
    TicketsService,
    TicketsRepository,
    TicketAttachmentsService,
    TicketAttachmentsRepository,
    TicketAccessService,
    TicketHistoriesService,
    TicketHistoriesRepository,
    TicketAssigneesService,
    TicketWhatsappNotifierService,
    TicketNotificationsService,
    TicketPeopleService,
    TicketWatchersRepository,
    TicketRelationsService,
    TicketRelationsRepository,
    TicketProblemTypesService,
    TicketProblemTypesRepository,
    TicketStockItemsService,
    TicketStockItemsRepository,
    TicketComputersRepository,
    TicketRemovedService,
  ],
  exports: [TicketsService, TicketAssigneesService, TicketHistoriesService],
})
export class TicketsModule {}
