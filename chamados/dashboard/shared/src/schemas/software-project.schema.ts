import { z } from 'zod';

import {
  isValidSoftwareProjectColor,
  PROJECT_DELIVERABLE_STATUSES,
} from '../domain/software-project.util';
import { archivedFilterSchema, archiveSchema } from './archive.schema';
import { boardDrillParamSchema } from './board-drill.schema';
import { paginationQuerySchema } from './pagination.schema';
import { partialUpdate } from './partial-update.schema';

export const SOFTWARE_PROJECT_NAME_MAX_LENGTH = 120;
export const SOFTWARE_PROJECT_DESCRIPTION_MAX_LENGTH = 2000;
export const SOFTWARE_PROJECT_FOCUS_MAX_LENGTH = 240;
export const PROJECT_DELIVERABLE_TITLE_MAX_LENGTH = 160;
export const PROJECT_DELIVERABLE_DESCRIPTION_MAX_LENGTH = 1000;

const isoDaySchema = z.iso.date('Use uma data válida');

export const SOFTWARE_PROJECT_STATUS_MAX_LENGTH = 80;
export const softwareProjectStatusSchema = z.string({ error: 'Escolha ou cadastre uma situação' })
  .trim().min(1, 'Escolha ou cadastre uma situação')
  .max(SOFTWARE_PROJECT_STATUS_MAX_LENGTH, `A situação pode ter até ${SOFTWARE_PROJECT_STATUS_MAX_LENGTH} caracteres`);

export const softwareProjectStatusOptionSchema = z.object({ value: softwareProjectStatusSchema, label: z.string() });
export type SoftwareProjectStatusOption = z.infer<typeof softwareProjectStatusOptionSchema>;
export const createSoftwareProjectStatusSchema = z.object({ name: softwareProjectStatusSchema });

export const softwareProjectColorSchema = z
  .string({ error: 'Escolha uma cor' })
  .trim()
  .refine(isValidSoftwareProjectColor, 'Escolha uma cor')
  .transform((value) => (value.startsWith('#') ? value.toLowerCase() : value));

export const projectDeliverableStatusSchema = z.enum(PROJECT_DELIVERABLE_STATUSES, {
  error: 'Escolha a situação da entrega',
});

export const softwareProjectDeliverableSchema = z.object({
  id: z.number().int(),
  projectId: z.number().int(),
  title: z.string().min(1).max(PROJECT_DELIVERABLE_TITLE_MAX_LENGTH),
  description: z.string().nullable(),
  status: projectDeliverableStatusSchema,
  dueDate: isoDaySchema.nullable(),
  ownerId: z.string().nullable(),
  ownerName: z.string().nullable(),
  position: z.number().int().min(0),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime().nullable(),
  archive: archiveSchema,
});

export type SoftwareProjectDeliverable = z.infer<typeof softwareProjectDeliverableSchema>;

/** Entrega resumida com o nome do projeto para busca de vínculos em Tarefas de Sistema. */
export const softwareProjectDeliverableOptionSchema = z.object({
  id: z.number().int(),
  projectId: z.number().int(),
  projectName: z.string(),
  title: z.string(),
  status: projectDeliverableStatusSchema,
  dueDate: isoDaySchema.nullable(),
});

export type SoftwareProjectDeliverableOption = z.infer<
  typeof softwareProjectDeliverableOptionSchema
>;

export const softwareProjectDeliverableOptionPageSchema = z.object({
  items: z.array(softwareProjectDeliverableOptionSchema),
  hasMore: z.boolean(),
});

export type SoftwareProjectDeliverableOptionPage = z.infer<
  typeof softwareProjectDeliverableOptionPageSchema
>;

export const softwareDeliverableSearchQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  projectId: z.coerce.number<number>().int().positive().optional(),
});

export type SoftwareDeliverableSearchQuery = z.infer<typeof softwareDeliverableSearchQuerySchema>;

export const createSoftwareProjectDeliverableSchema = z.object({
  title: z
    .string({ error: 'Informe o título da entrega' })
    .trim()
    .min(1, 'Informe o título da entrega')
    .max(
      PROJECT_DELIVERABLE_TITLE_MAX_LENGTH,
      `O título pode ter até ${PROJECT_DELIVERABLE_TITLE_MAX_LENGTH} caracteres`,
    ),
  description: z
    .string()
    .trim()
    .max(
      PROJECT_DELIVERABLE_DESCRIPTION_MAX_LENGTH,
      `A descrição pode ter até ${PROJECT_DELIVERABLE_DESCRIPTION_MAX_LENGTH} caracteres`,
    )
    .optional()
    .nullable(),
  status: projectDeliverableStatusSchema.default('planned'),
  dueDate: isoDaySchema.optional().nullable(),
  ownerId: z.string().trim().min(1).optional().nullable(),
  position: z.number().int().min(0).optional(),
});

export type CreateSoftwareProjectDeliverableInput = z.input<
  typeof createSoftwareProjectDeliverableSchema
>;

export const updateSoftwareProjectDeliverableSchema = partialUpdate(
  createSoftwareProjectDeliverableSchema,
);
export type UpdateSoftwareProjectDeliverableInput = z.infer<
  typeof updateSoftwareProjectDeliverableSchema
>;

export const softwareProjectDeliverableFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Informe o título da entrega')
    .max(
      PROJECT_DELIVERABLE_TITLE_MAX_LENGTH,
      `O título pode ter até ${PROJECT_DELIVERABLE_TITLE_MAX_LENGTH} caracteres`,
    ),
  description: z
    .string()
    .trim()
    .max(
      PROJECT_DELIVERABLE_DESCRIPTION_MAX_LENGTH,
      `A descrição pode ter até ${PROJECT_DELIVERABLE_DESCRIPTION_MAX_LENGTH} caracteres`,
    ),
  status: projectDeliverableStatusSchema,
  dueDate: z.string().trim(),
  ownerId: z.string(),
});

export type SoftwareProjectDeliverableForm = z.infer<typeof softwareProjectDeliverableFormSchema>;

export const softwareProjectSchema = z.object({
  id: z.number().int(),
  name: z.string().min(1).max(SOFTWARE_PROJECT_NAME_MAX_LENGTH),
  description: z.string().nullable(),
  repositoryUrl: z.string().min(1),
  status: softwareProjectStatusSchema,
  color: softwareProjectColorSchema,
  githubRepoOwner: z.string().nullable(),
  githubRepoName: z.string().nullable(),
  /** Quem responde pelo sistema (só informação). Nulo quando ninguém foi escolhido. */
  responsibleId: z.string().nullable(),
  responsibleName: z.string().nullable(),
  /** Previsão de entrega do projeto (`YYYY-MM-DD`). Nula quando não há prazo definido. */
  targetDate: isoDaySchema.nullable().optional(),
  /** Frase curta com o foco atual ("o que está em andamento agora") para o gestor bater o olho. */
  currentFocus: z.string().nullable().optional(),
  openTicketsCount: z.number().int().default(0),
  pullRequestsCount: z.number().int().default(0),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime().nullable(),
  /** Nulo em uso; excluir arquiva o sistema, e o "Desfazer" devolve. */
  archive: archiveSchema,
});

export type SoftwareProject = z.infer<typeof softwareProjectSchema>;

export const createSoftwareProjectSchema = z.object({
  name: z
    .string({ error: 'Informe o nome do sistema' })
    .trim()
    .min(1, 'Informe o nome do sistema')
    .max(
      SOFTWARE_PROJECT_NAME_MAX_LENGTH,
      `O nome pode ter até ${SOFTWARE_PROJECT_NAME_MAX_LENGTH} caracteres`,
    ),
  description: z
    .string()
    .trim()
    .max(
      SOFTWARE_PROJECT_DESCRIPTION_MAX_LENGTH,
      `A descrição pode ter até ${SOFTWARE_PROJECT_DESCRIPTION_MAX_LENGTH} caracteres`,
    )
    .optional()
    .nullable(),
  repositoryUrl: z
    .string({ error: 'Informe o link ou identificador do repositório no GitHub' })
    .trim()
    .min(1, 'Informe o link do repositório no GitHub'),
  status: softwareProjectStatusSchema,
  color: softwareProjectColorSchema.default('blue'),
  /**
   * O id de quem responde pelo sistema, entre quem atende a área de Sistema. Nulo tira o
   * responsável. Só o id entra: o nome quem põe é o servidor.
   */
  responsibleId: z.string().trim().min(1).nullable().optional(),
  targetDate: isoDaySchema.nullable().optional(),
  currentFocus: z
    .string()
    .trim()
    .max(
      SOFTWARE_PROJECT_FOCUS_MAX_LENGTH,
      `O foco atual pode ter até ${SOFTWARE_PROJECT_FOCUS_MAX_LENGTH} caracteres`,
    )
    .nullable()
    .optional(),
});

export type CreateSoftwareProjectInput = z.infer<typeof createSoftwareProjectSchema>;

export const updateSoftwareProjectSchema = partialUpdate(createSoftwareProjectSchema);
export type UpdateSoftwareProjectInput = z.infer<typeof updateSoftwareProjectSchema>;

export const softwareProjectListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  status: softwareProjectStatusSchema.optional(),
  archived: archivedFilterSchema,
  /** O recorte de um clique no painel (`board-drill.schema`): estreita a lista ao item clicado. */
  drill: boardDrillParamSchema.optional(),
});

export type SoftwareProjectListQuery = z.infer<typeof softwareProjectListQuerySchema>;

/** Forma do formulário na web. */
export const softwareProjectFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Informe o nome do sistema')
    .max(
      SOFTWARE_PROJECT_NAME_MAX_LENGTH,
      `O nome pode ter até ${SOFTWARE_PROJECT_NAME_MAX_LENGTH} caracteres`,
    ),
  description: z
    .string()
    .trim()
    .max(
      SOFTWARE_PROJECT_DESCRIPTION_MAX_LENGTH,
      `A descrição pode ter até ${SOFTWARE_PROJECT_DESCRIPTION_MAX_LENGTH} caracteres`,
    ),
  repositoryUrl: z.string().trim().min(1, 'Informe o link do repositório no GitHub'),
  status: softwareProjectStatusSchema,
  color: softwareProjectColorSchema,
  /** Vazio é "sem responsável". */
  responsibleId: z.string(),
  /** Vazio é "sem previsão definida". */
  targetDate: z.string().trim(),
  currentFocus: z
    .string()
    .trim()
    .max(
      SOFTWARE_PROJECT_FOCUS_MAX_LENGTH,
      `O foco atual pode ter até ${SOFTWARE_PROJECT_FOCUS_MAX_LENGTH} caracteres`,
    ),
});

export type SoftwareProjectForm = z.infer<typeof softwareProjectFormSchema>;
