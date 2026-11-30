import { sql } from 'drizzle-orm';
import { boolean, index, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { uuidV7 } from '@template/shared/domain/uuid.util';

import { auditSchema } from './schemas.schema';

/** Os quatro níveis do contrato (`notification.schema.ts`), como o banco os guarda. */
const SEVERITIES = ['urgent', 'important', 'normal', 'info'] as const;

/**
 * AS NOTIFICAÇÕES DE CADA PESSOA — uma linha por pessoa por notificação (o sininho).
 *
 * Moram em `audit` porque são registro do que o sistema disse a quem, e só crescem: ler
 * carimba `read_at`, e nada é apagado.
 *
 * `recipient_id` é texto, e não chave estrangeira: a pessoa mora no admin-console (o mesmo
 * desenho do `actor_id` do histórico).
 *
 * `dedupe_key` é a trava da repetição: o mesmo fato (o chamado 42 foi aberto) para a mesma
 * pessoa vira UMA notificação, por mais que o pedido chegue duas vezes.
 */
export const notifications = auditSchema.table(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom().$defaultFn(uuidV7),
    recipientId: text('recipient_id').notNull(),
    /** O assunto, uma chave do catálogo (`ticket.opened`). */
    topic: text('topic').notNull(),
    severity: text('severity', { enum: SEVERITIES }).notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    /** Para onde o clique leva (a tela do assunto). Os dois juntos, ou nenhum. */
    actionLabel: text('action_label'),
    actionTo: text('action_to'),
    dedupeKey: text('dedupe_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('notifications_recipient_dedupe_idx').on(table.recipientId, table.dedupeKey),
    /* O sininho lê por pessoa, da mais nova para a mais velha. */
    index('notifications_recipient_created_idx').on(table.recipientId, table.createdAt.desc()),
    index('notifications_recipient_unread_idx')
      .on(table.recipientId)
      .where(sql`${table.readAt} is null`),
  ],
);

export type NotificationRow = typeof notifications.$inferSelect;
export type NotificationInsert = typeof notifications.$inferInsert;

/**
 * O QUE O SISTEMA NOTIFICA — uma linha por assunto, escolhida pelo administrador no perfil.
 * Assunto sem linha vale o padrão do catálogo (`NOTIFICATION_CATALOG`).
 */
export const notificationSettings = auditSchema.table('notification_settings', {
  topic: text('topic').primaryKey(),
  isEnabled: boolean('is_enabled').notNull(),
  severity: text('severity', { enum: SEVERITIES }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  /** Quem escolheu por último — o id do admin-console. */
  updatedBy: text('updated_by'),
});

export type NotificationSettingRow = typeof notificationSettings.$inferSelect;
