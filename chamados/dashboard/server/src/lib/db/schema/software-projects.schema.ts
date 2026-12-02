import {
  SOFTWARE_PROJECT_COLORS,
} from '@template/shared/domain/software-project.util';
import { sql } from 'drizzle-orm';
import { check, date, index, serial, text, timestamp } from 'drizzle-orm/pg-core';

import { archiveColumns } from '../archive.util';
import { softwareSchema } from './schemas.schema';

function valuesFor(values: readonly string[]) {
  return sql.raw(values.map((value) => `'${value}'`).join(', '));
}

/**
 * Os SISTEMAS E PROJETOS DE SOFTWARE: cadastros dos sistemas em que a equipe trabalha.
 *
 * Cada sistema guarda seu repositório no GitHub para integração automática com Issues e PRs.
 */
export const softwareProjects = softwareSchema.table(
  'software_projects',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description'),
    repositoryUrl: text('repository_url').notNull(),
    status: text('status').notNull(),
    color: text('color').notNull().default('blue'),
    githubRepoOwner: text('github_repo_owner'),
    githubRepoName: text('github_repo_name'),
    /**
     * Quem responde pelo sistema — só informação, não muda a quem os chamados vão. É sempre
     * alguém que atende a área de Sistema; o NOME é carimbado pelo servidor a partir do
     * cadastro de quem atende, nunca vem do corpo (o mesmo desenho do responsável do chamado).
     */
    responsibleId: text('responsible_id'),
    responsibleName: text('responsible_name'),
    /** Previsão de entrega do projeto (`YYYY-MM-DD`). */
    targetDate: date('target_date', { mode: 'string' }),
    /** Frase curta do foco atual do projeto para acompanhamento rápido da gestão. */
    currentFocus: text('current_focus'),

    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    createdBy: text('created_by').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }),
    updatedBy: text('updated_by'),
    /* Excluir ARQUIVA: o sistema sai das listas, com o histórico e os chamados guardados. */
    ...archiveColumns(),
  },
  (table) => [
    index('software_projects_status_idx').on(table.status),
    index('software_projects_name_idx').on(table.name),
    check(
      'software_projects_color_valid',
      sql`${table.color} in (${valuesFor(SOFTWARE_PROJECT_COLORS)}) or ${table.color} ~ '^#[0-9a-fA-F]{6}$'`,
    ),
  ],
);

export type SoftwareProjectRow = typeof softwareProjects.$inferSelect;
export type SoftwareProjectInsert = typeof softwareProjects.$inferInsert;
