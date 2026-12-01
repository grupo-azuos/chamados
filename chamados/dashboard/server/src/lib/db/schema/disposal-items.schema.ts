import { DISPOSAL_TYPES } from '@template/shared/domain/disposal.util';
import { PART_CATEGORIES } from '@template/shared/domain/part-catalog.util';
import { sql } from 'drizzle-orm';
import { check, index, integer, serial, text, timestamp } from 'drizzle-orm/pg-core';

import { archiveColumns } from '../archive.util';
import { computers } from './computers.schema';
import { parts } from './parts.schema';
import { inventorySchema } from './schemas.schema';
import { tickets } from './tickets.schema';

function valuesFor(values: readonly string[]) {
  return sql.raw(values.map((value) => `'${value}'`).join(', '));
}

/**
 * ITENS LIVRES DO DESCARTE da Infraestrutura — tudo o que saiu de uso sem ser um computador do
 * inventário nem uma movimentação direta de estoque do depósito (ex.: fonte queimada, monitor
 * avulso, periférico), podendo vincular opcionalmente a uma máquina, a uma peça ou a um chamado.
 */
export const disposalItems = inventorySchema.table(
  'disposal_items',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    category: text('category', { enum: PART_CATEGORIES }).notNull().default('other'),
    quantity: integer('quantity').notNull().default(1),
    type: text('type', { enum: DISPOSAL_TYPES }).notNull(),
    reason: text('reason').notNull(),

    computerId: integer('computer_id').references(() => computers.id, { onDelete: 'set null' }),
    partId: integer('part_id').references(() => parts.id, { onDelete: 'set null' }),
    ticketId: integer('ticket_id').references(() => tickets.id, { onDelete: 'set null' }),

    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    createdBy: text('created_by').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }),
    updatedBy: text('updated_by'),
    ...archiveColumns(),
  },
  (table) => [
    index('disposal_items_created_idx').on(table.createdAt.desc()),
    index('disposal_items_ticket_idx').on(table.ticketId),
    check('disposal_items_type_valid', sql`${table.type} in (${valuesFor(DISPOSAL_TYPES)})`),
    check(
      'disposal_items_category_valid',
      sql`${table.category} in (${valuesFor(PART_CATEGORIES)})`,
    ),
    check('disposal_items_quantity_positive', sql`${table.quantity} > 0`),
  ],
);

export type DisposalItemRow = typeof disposalItems.$inferSelect;
export type DisposalItemInsert = typeof disposalItems.$inferInsert;
