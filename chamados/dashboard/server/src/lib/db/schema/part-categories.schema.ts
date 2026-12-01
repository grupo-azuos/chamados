import { sql } from 'drizzle-orm';
import { serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

import { inventorySchema } from './schemas.schema';

/**
 * Categorias cadastradas pelo combobox do Depósito e do Descarte.
 *
 * Além desta tabela, os nomes dos próprios itens do depósito (`inventory.parts.name`) e
 * categorias já gravadas em peças/descartes também aparecem como opções no catálogo.
 */
export const partCategories = inventorySchema.table(
  'part_categories',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    createdBy: text('created_by').notNull(),
  },
  (table) => [uniqueIndex('part_categories_name_idx').on(sql`lower(${table.name})`)],
);

export type PartCategoryRow = typeof partCategories.$inferSelect;
export type PartCategoryInsert = typeof partCategories.$inferInsert;
