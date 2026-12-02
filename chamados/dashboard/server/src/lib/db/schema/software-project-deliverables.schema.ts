import { PROJECT_DELIVERABLE_STATUSES } from '@template/shared/domain/software-project.util';
import { sql } from 'drizzle-orm';
import { check, date, index, integer, serial, text, timestamp } from 'drizzle-orm/pg-core';

import { archiveColumns } from '../archive.util';
import { softwareSchema } from './schemas.schema';
import { softwareProjects } from './software-projects.schema';

function valuesFor(values: readonly string[]) {
  return sql.raw(values.map((value) => `'${value}'`).join(', '));
}

/**
 * ENTREGAS E MARCOS DE UM SISTEMA — cada funcionalidade ou fase planejada no projeto, com prazo,
 * responsável e situação. Aparece nos Clusters e na Timeline Fluxo para acompanhamento de prazos.
 */
export const softwareProjectDeliverables = softwareSchema.table(
  'software_project_deliverables',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .notNull()
      .references(() => softwareProjects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    status: text('status', { enum: PROJECT_DELIVERABLE_STATUSES }).notNull().default('planned'),
    dueDate: date('due_date', { mode: 'string' }),
    ownerId: text('owner_id'),
    ownerName: text('owner_name'),
    position: integer('position').notNull().default(0),

    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    createdBy: text('created_by').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }),
    updatedBy: text('updated_by'),
    ...archiveColumns(),
  },
  (table) => [
    index('software_project_deliverables_project_idx').on(table.projectId, table.position),
    index('software_project_deliverables_due_idx').on(table.dueDate),
    index('software_project_deliverables_owner_idx').on(table.ownerId),
    check(
      'software_project_deliverables_status_valid',
      sql`${table.status} in (${valuesFor(PROJECT_DELIVERABLE_STATUSES)})`,
    ),
    check(
      'software_project_deliverables_title_not_blank',
      sql`length(btrim(${table.title})) > 0`,
    ),
  ],
);

export type SoftwareProjectDeliverableRow = typeof softwareProjectDeliverables.$inferSelect;
export type SoftwareProjectDeliverableInsert = typeof softwareProjectDeliverables.$inferInsert;
