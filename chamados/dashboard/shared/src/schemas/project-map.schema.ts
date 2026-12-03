import { z } from 'zod';

import {
  PROJECT_DELIVERABLE_STATUSES,
  SCHEDULE_EVENT_CATEGORIES,
  SCHEDULE_EVENT_KINDS,
  TIMELINE_EVENT_STATUSES,
  TIMELINE_EVENT_TYPES,
} from '../domain/software-project.util';
import { TASK_STATUSES } from '../domain/task-flow.util';
import { TICKET_PRIORITIES, TICKET_STATUSES } from '../domain/ticket-status.util';
import {
  softwareProjectColorSchema,
  softwareProjectStatusSchema,
} from './software-project.schema';

/**
 * O MAPA DOS PROJETOS — cada sistema com entregas e prazos, tarefas, chamados, PRs/issues do
 * GitHub e compromissos do cronograma. O recorte é leve de propósito (sem dump de commits) para a
 * tela abrir instantaneamente no formato de Clusters e Timeline Fluxo.
 */
export const PROJECT_MAP_CLOSED_PER_TYPE = 15;

const isoDay = z.iso.date('Use uma data válida');

export const projectMapQuerySchema = z.object({
  /** O período: só o que aconteceu ou vence de `from` a `to` (os dois dias inclusos). */
  from: isoDay.optional(),
  to: isoDay.optional(),
  /** Só o que é da pessoa (pelo id): entregas, tarefas, chamados, cronograma e GitHub dela. */
  personId: z.string().trim().min(1).optional(),
  /** Os sistemas do mapa, separados por vírgula; sem ele, todos os em uso. */
  ids: z
    .string()
    .trim()
    .regex(/^\d+(,\d+)*$/, 'Escolha os sistemas pela lista')
    .transform((value) => value.split(',').map(Number))
    .optional(),
});

export type ProjectMapQuery = z.infer<typeof projectMapQuerySchema>;

/**
 * UM SISTEMA NA LISTA DA CENTRAL — o andamento num olhar, para quem pede chamado: o nome, para que
 * serve, a situação, os chamados abertos e o último movimento no GitHub. O card leva ao mapa dele.
 */
export const supportSystemSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  description: z.string().nullable(),
  status: softwareProjectStatusSchema,
  openTickets: z.number().int(),
  openIssues: z.number().int(),
  lastActivityAt: z.iso.datetime({ offset: true }).nullable(),
});

export type SupportSystem = z.infer<typeof supportSystemSchema>;

/** O mapa de UM sistema na Central: o período e a pessoa; o sistema vem no endereço. */
export const supportProjectMapQuerySchema = projectMapQuerySchema.omit({ ids: true });
export type SupportProjectMapQuery = z.infer<typeof supportProjectMapQuerySchema>;

export const projectMapEventSchema = z.object({
  id: z.number().int(),
  type: z.enum(TIMELINE_EVENT_TYPES),
  /** `#42` (PR, issue) ou o começo do commit (merge). */
  externalId: z.string().nullable(),
  title: z.string(),
  status: z.enum(TIMELINE_EVENT_STATUSES),
  url: z.string().nullable(),
  author: z.string().nullable(),
  eventDate: z.iso.datetime({ offset: true }),
});

export type ProjectMapEvent = z.infer<typeof projectMapEventSchema>;

export const projectMapTicketSchema = z.object({
  id: z.number().int(),
  status: z.enum(TICKET_STATUSES),
  isClosed: z.boolean(),
  description: z.string(),
  /** A issue do chamado (1:1), quando ele tem. */
  githubIssueNumber: z.number().int().nullable(),
  priority: z.enum(TICKET_PRIORITIES).nullable().optional(),
  requesterName: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  assignee: z.string().nullable().optional(),
  createdAt: z.iso.datetime({ offset: true }).nullable().optional(),
  /** Quando ele fechou. */
  closedAt: z.iso.datetime({ offset: true }).nullable().optional(),
});

export type ProjectMapTicket = z.infer<typeof projectMapTicketSchema>;

export const projectMapTaskSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  status: z.enum(TASK_STATUSES),
  ticketId: z.number().int().nullable(),
  startDate: isoDay.nullable().optional(),
  dueDate: isoDay.nullable().optional(),
  ownerId: z.string().nullable().optional(),
  ownerName: z.string().nullable().optional(),
  stageLabel: z.string().nullable().optional(),
  progress: z
    .object({
      done: z.number().int().min(0),
      total: z.number().int().min(0),
    })
    .optional(),
  /** Entregas de projeto às quais esta tarefa está vinculada diretamente. */
  deliverableIds: z.array(z.number().int()).optional(),
  /** Itens do cronograma aos quais esta tarefa está vinculada diretamente. */
  scheduleEventIds: z.array(z.number().int()).optional(),
});

export type ProjectMapTask = z.infer<typeof projectMapTaskSchema>;

export const projectMapDeliverableSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  description: z.string().nullable(),
  status: z.enum(PROJECT_DELIVERABLE_STATUSES),
  dueDate: isoDay.nullable(),
  ownerId: z.string().nullable(),
  ownerName: z.string().nullable(),
  position: z.number().int().min(0),
  updatedAt: z.iso.datetime({ offset: true }).nullable().optional(),
});

export type ProjectMapDeliverable = z.infer<typeof projectMapDeliverableSchema>;

export const projectMapScheduleSchema = z.object({
  id: z.number().int(),
  kind: z.enum(SCHEDULE_EVENT_KINDS),
  title: z.string(),
  category: z.enum(SCHEDULE_EVENT_CATEGORIES),
  date: isoDay,
  startTime: z.string(),
  endTime: z.string().nullable(),
  createdById: z.string().nullable(),
  createdByName: z.string(),
});

export type ProjectMapSchedule = z.infer<typeof projectMapScheduleSchema>;

/** Mantidos vazios no mapa leve por compatibilidade de contrato com versões anteriores. */
export const projectMapCommitSchema = z.object({
  sha: z.string(),
  parents: z.array(z.string()),
  message: z.string(),
  authorLogin: z.string().nullable(),
  authorName: z.string(),
  committedAt: z.iso.datetime({ offset: true }),
});

export type ProjectMapCommit = z.infer<typeof projectMapCommitSchema>;

export const projectMapBranchSchema = z.object({
  name: z.string(),
  headSha: z.string().nullable(),
  firstSeenAt: z.iso.datetime({ offset: true }),
  lastPushAt: z.iso.datetime({ offset: true }).nullable(),
});

export type ProjectMapBranch = z.infer<typeof projectMapBranchSchema>;

export const projectMapTagSchema = z.object({ name: z.string(), sha: z.string() });

export type ProjectMapTag = z.infer<typeof projectMapTagSchema>;

export const projectMapEntrySchema = z.object({
  project: z.object({
    id: z.number().int(),
    name: z.string(),
    repositoryUrl: z.string(),
    status: softwareProjectStatusSchema,
    color: softwareProjectColorSchema.optional(),
    responsibleId: z.string().nullable().optional(),
    responsibleName: z.string().nullable().optional(),
    targetDate: isoDay.nullable().optional(),
    currentFocus: z.string().nullable().optional(),
  }),
  deliverables: z.array(projectMapDeliverableSchema).default([]),
  events: z.array(projectMapEventSchema),
  /** Quantos eventos já fechados ficaram de fora (os mais antigos). */
  hiddenEvents: z.number().int().min(0),
  tickets: z.array(projectMapTicketSchema),
  tasks: z.array(projectMapTaskSchema),
  schedule: z.array(projectMapScheduleSchema).default([]),
  commits: z.array(projectMapCommitSchema).default([]),
  branches: z.array(projectMapBranchSchema).default([]),
  tags: z.array(projectMapTagSchema).default([]),
});

export type ProjectMapEntry = z.infer<typeof projectMapEntrySchema>;

export const projectMapSchema = z.object({
  entries: z.array(projectMapEntrySchema),
  /** A conta do GitHub da pessoa do filtro; nula sem conta vinculada. */
  personLogin: z.string().nullable(),
});

export type ProjectMap = z.infer<typeof projectMapSchema>;
