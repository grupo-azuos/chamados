import { ValkeyModule } from './lib/cache/valkey.module';
import { join } from 'node:path';

import { Module } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ZodValidationPipe } from './lib/http/zod-validation.pipe';

import { AuthModule } from './lib/auth/auth.module';
import { AppConfigModule } from './lib/config/app-config.module';
import { DbModule } from './lib/db/db.module';
import { LoggingModule } from './lib/http/logging.module';
import { staticCacheHeaders } from './lib/http/static-cache.util';
import { SecurityModule } from './lib/security/security.module';
import { StorageModule } from './lib/storage/storage.module';
import { AuthApiModule } from './modules/auth/auth.module';
import { GithubIntegrationModule } from './modules/github-integration/github-integration.module';
import { GithubWebhooksModule } from './modules/github-webhooks/github-webhooks.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { TraceabilityModule } from './modules/traceability/traceability.module';
import { WhatsappModule } from './modules/whatsapp/whatsapp.module';
import { WhatsappIntakeModule } from './modules/whatsapp-intake/whatsapp-intake.module';
import { BudgetModule } from './modules/budget/budget.module';
import { ComputersModule } from './modules/computers/computers.module';
import { DepartmentsModule } from './modules/departments/departments.module';
import { DisposalsModule } from './modules/disposals/disposals.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { DashboardBoardsModule } from './modules/dashboard-boards/dashboard-boards.module';
import { HistoryModule } from './modules/history/history.module';
import { HolidaysModule } from './modules/holidays/holidays.module';
import { HealthModule } from './modules/health/health.module';
import { NotificationCatalogModule } from './modules/notification-catalog/notification-catalog.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { MaintenancesModule } from './modules/maintenances/maintenances.module';
import { NetworkModule } from './modules/network/network.module';
import { InventoryItemsModule } from './modules/inventory-items/inventory-items.module';
import { MaintenanceDashboardModule } from './modules/maintenance-dashboard/maintenance-dashboard.module';
import { MaintenanceQuotesModule } from './modules/maintenance-quotes/maintenance-quotes.module';
import { PartsModule } from './modules/parts/parts.module';
import { RolesModule } from './modules/roles/roles.module';
import { SoftwareProjectsModule } from './modules/software-projects/software-projects.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { TransfersModule } from './modules/transfers/transfers.module';

/**
 * Serve o build do client — sem Nginx, sem container à parte. Atrás do Traefik, esta
 * imagem responde `/` (SPA) e `/api/v1` (Nest) sozinha. Em desenvolvimento a pasta não existe
 * (o Vite serve o client em :5005), e o `express.static` por baixo simplesmente devolve 404
 * em silêncio — não derruba o boot.
 */
const CLIENT_DIST = join(__dirname, '..', '..', 'client', 'dist');

/**
 * O pipe de validação é global: requisição com corpo fora do contrato é recusada antes de
 * chegar ao controller, e a resposta nomeia o campo. Dizer "dados inválidos" sem dizer qual
 * campo obriga a pessoa a adivinhar, e ela desiste antes de acertar.
 *
 * MÓDULO NOVO ENTRA NA LISTA DE `imports`. Esquecer é o motivo nº 1 de "a rota dá 404".
 */
@Module({
  imports: [
    ValkeyModule,
    ServeStaticModule.forRoot({
      rootPath: CLIENT_DIST,
      exclude: ['/api/{*path}', '/docs', '/docs/{*path}', '/docs-json'],
      /* Arquivo com hash fica um ano no navegador; o resto (index.html, service worker,
         favicon) revalida a cada carga. A regra e o porquê estão em `static-cache.util.ts`. */
      serveStaticOptions: { setHeaders: staticCacheHeaders(CLIENT_DIST) },
    }),
    AppConfigModule,
    /* Logo depois da configuração: o log precisa do `API_LOG_LEVEL` e tem de existir antes de
       qualquer outro módulo escrever a primeira linha. */
    LoggingModule,
    /* `@Global` só vale a partir do momento em que o módulo é registrado UMA vez. Sem esta
       linha o token `DB` não existe em lugar nenhum, e todo repository falha na injeção. */
    DbModule,
    /* Mesma razão do DbModule: `@Global` só passa a valer depois de registrado aqui. */
    StorageModule,
    /* Cabeçalhos do navegador e trava de requisição por IP. Entra ANTES do AuthModule porque
       o pedido abusivo precisa ser recusado antes de custar uma ida ao banco para descobrir
       quem está pedindo. */
    SecurityModule,
    AuthModule,
    AuthApiModule,
    /* Logo depois da identidade: o histórico precisa saber quem mudou o quê. */
    HistoryModule,
    /* As notificações de cada pessoa: o sininho e o "O que notificar" do perfil. */
    NotificationsModule,
    GithubIntegrationModule,
    GithubWebhooksModule,
    TasksModule,
    TraceabilityModule,
    WhatsappModule,
    WhatsappIntakeModule,
    HealthModule,
    /* A rota de MÁQUINA do admin-console: o que este sistema notifica. */
    NotificationCatalogModule,
    DepartmentsModule,
    TicketsModule,
    ComputersModule,
    DisposalsModule,
    MaintenancesModule,
    PartsModule,
    InventoryItemsModule,
    MaintenanceQuotesModule,
    MaintenanceDashboardModule,
    DashboardModule,
    DashboardBoardsModule,
    HolidaysModule,
    NetworkModule,
    BudgetModule,
    TransfersModule,
    RolesModule,
    SoftwareProjectsModule,
  ],
  providers: [{ provide: APP_PIPE, useClass: ZodValidationPipe }],
})
export class AppModule {}
