import { sql } from 'drizzle-orm';
import { serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

import { inventorySchema } from './schemas.schema';

/**
 * Motivos cadastráveis do Descarte da Infraestrutura.
 *
 * Sem lista fixa de tipos: quem registra um descarte escolhe um motivo já existente ou cadastra um
 * novo ali mesmo no combobox. Motivos já gravados em máquinas, baixas de estoque ou itens livres
 * também aparecem no catálogo para manter o histórico reaproveitável.
 */
export const disposalReasons = inventorySchema.table(
  'disposal_reasons',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    createdBy: text('created_by').notNull(),
  },
  (table) => [uniqueIndex('disposal_reasons_name_idx').on(sql`lower(${table.name})`)],
);

export type DisposalReasonRow = typeof disposalReasons.$inferSelect;
export type DisposalReasonInsert = typeof disposalReasons.$inferInsert;
