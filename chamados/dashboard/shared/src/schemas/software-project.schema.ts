import { z } from 'zod';

import {
  SOFTWARE_PROJECT_COLORS,
} from '../domain/software-project.util';
import { archivedFilterSchema, archiveSchema } from './archive.schema';
import { boardDrillParamSchema } from './board-drill.schema';
import { paginationQuerySchema } from './pagination.schema';
import { partialUpdate } from './partial-update.schema';

export const SOFTWARE_PROJECT_NAME_MAX_LENGTH = 120;
export const SOFTWARE_PROJECT_DESCRIPTION_MAX_LENGTH = 2000;

export const SOFTWARE_PROJECT_STATUS_MAX_LENGTH = 80;
export const softwareProjectStatusSchema = z.string({ error: 'Escolha ou cadastre uma situação' })
  .trim().min(1, 'Escolha ou cadastre uma situação')
  .max(SOFTWARE_PROJECT_STATUS_MAX_LENGTH, `A situação pode ter até ${SOFTWARE_PROJECT_STATUS_MAX_LENGTH} caracteres`);

export const softwareProjectStatusOptionSchema = z.object({ value: softwareProjectStatusSchema, label: z.string() });
export type SoftwareProjectStatusOption = z.infer<typeof softwareProjectStatusOptionSchema>;
export const createSoftwareProjectStatusSchema = z.object({ name: softwareProjectStatusSchema });

export const softwareProjectColorSchema = z.enum(SOFTWARE_PROJECT_COLORS, {
  error: 'Escolha uma cor',
});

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
});

export type SoftwareProjectForm = z.infer<typeof softwareProjectFormSchema>;
