import { githubConnections, githubOauthStates } from './schema/github-connections.schema';
import { githubWebhookEvents } from './schema/github-webhook-events.schema';
import { computerAlerts } from './schema/computer-alerts.schema';
import { computerSamples } from './schema/computer-samples.schema';
import { computerTransfers } from './schema/computer-transfers.schema';
import { computers } from './schema/computers.schema';
import { computerResponsibleHistory } from './schema/computer-responsible-history.schema';
import { dashboardBoards, savedFilters } from './schema/dashboard-boards.schema';
import { disposalItems } from './schema/disposal-items.schema';
import { disposalReasons } from './schema/disposal-reasons.schema';
import { history } from './schema/history.schema';
import { notifications, notificationSettings } from './schema/notifications.schema';
import { internalRoles } from './schema/internal-roles.schema';
import { superAdmins } from './schema/super-admins.schema';
import { inventoryItems } from './schema/inventory-items.schema';
import { inventoryItemEvents } from './schema/inventory-item-events.schema';
import { inventoryMovements } from './schema/inventory-movements.schema';
import { maintenanceQuotes } from './schema/maintenance-quotes.schema';
import { maintenanceSchedules } from './schema/maintenance-schedules.schema';
import { maintenances } from './schema/maintenances.schema';
import { networkEvents } from './schema/network-events.schema';
import { partCategories } from './schema/part-categories.schema';
import { partMovements } from './schema/part-movements.schema';
import { parts } from './schema/parts.schema';
import { softwareProjects } from './schema/software-projects.schema';
import { softwareProjectDeliverables } from './schema/software-project-deliverables.schema';
import { softwareProjectStatuses } from './schema/software-project-statuses.schema';
import { softwareBranches, softwareCommits, softwareTags } from './schema/software-git.schema';
import { softwareTimelineEvents } from './schema/software-timeline-events.schema';
import { softwareScheduleEvents } from './schema/software-schedule-events.schema';
import { ticketAreas } from './schema/ticket-areas.schema';
import { ticketAttachments } from './schema/ticket-attachments.schema';
import { ticketComputers } from './schema/ticket-computers.schema';
import { ticketHistories } from './schema/ticket-histories.schema';
import { ticketProblemTypes } from './schema/ticket-problem-types.schema';
import { ticketServiceOrders } from './schema/ticket-service-orders.schema';
import { ticketRelations } from './schema/ticket-relations.schema';
import { ticketStockItems } from './schema/ticket-stock-items.schema';
import { ticketWatchers } from './schema/ticket-watchers.schema';
import { tickets } from './schema/tickets.schema';
import { taskLinks, taskPeople, taskStages, taskSteps, tasks } from './schema/tasks.schema';
import {
  whatsappConnections,
  whatsappMessages,
  whatsappTemplates,
} from './schema/whatsapp-connections.schema';
import {
  whatsappConversations,
  whatsappInboundMessages,
} from './schema/whatsapp-conversations.schema';

/**
 * O objeto de schema que o Drizzle exige para as consultas relacionais.
 *
 * Isto NÃO é um barril: barril é re-exportar uma pasta para esconder de onde o código vem.
 * Aqui o objeto é o dado — é o argumento que `drizzle(client, { schema })` recebe, e sem ele
 * `db.query.tickets.findMany()` não existe. Todo o resto do código continua importando a tabela
 * do arquivo dela.
 *
 * Tabela nova entra aqui, na mesma mudança em que o arquivo `<nome>.schema.ts` é criado.
 */
export const drizzleSchema = {
  computerResponsibleHistory,
  tasks,
  taskStages,
  taskSteps,
  taskLinks,
  taskPeople,
  dashboardBoards,
  savedFilters,
  githubConnections,
  githubWebhookEvents,
  githubOauthStates,
  whatsappConnections,
  whatsappMessages,
  whatsappTemplates,
  whatsappConversations,
  whatsappInboundMessages,
  softwareProjects,
  softwareProjectDeliverables,
  softwareProjectStatuses,
  softwareTimelineEvents,
  softwareCommits,
  softwareBranches,
  softwareTags,
  softwareScheduleEvents,
  tickets,
  ticketAreas,
  ticketAttachments,
  ticketComputers,
  ticketHistories,
  ticketProblemTypes,
  ticketServiceOrders,
  ticketRelations,
  ticketStockItems,
  ticketWatchers,
  computers,
  computerSamples,
  computerAlerts,
  computerTransfers,
  maintenances,
  maintenanceSchedules,
  parts,
  partCategories,
  partMovements,
  disposalItems,
  disposalReasons,
  inventoryItems,
  inventoryItemEvents,
  inventoryMovements,
  maintenanceQuotes,
  networkEvents,
  internalRoles,
  superAdmins,
  history,
  notifications,
  notificationSettings,
};

export type DrizzleSchema = typeof drizzleSchema;
