import { sql } from 'drizzle-orm';
import { serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

import { softwareSchema } from './schemas.schema';

/** As situações cadastradas na busca ficam disponíveis mesmo antes de algum sistema usá-las. */
export const softwareProjectStatuses = softwareSchema.table('software_project_statuses', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  createdBy: text('created_by').notNull(),
}, (table) => [uniqueIndex('software_project_statuses_name_idx').on(sql`lower(${table.name})`)]);
