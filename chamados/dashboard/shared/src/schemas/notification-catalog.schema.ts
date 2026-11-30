import { z } from 'zod';

import { NOTIFICATION_CATALOG } from './notification-catalog';
import { notificationSeveritySchema } from './notification.schema';

/**
 * O CONTRATO DO CATÁLOGO DE NOTIFICAÇÕES — o que o admin-console lê de cada sistema.
 *
 * Igual em todo sistema da casa, e igual ao `publishedNotificationCatalogSchema` do shared do
 * admin-console: a resposta é `{ data: { events: [...] } }`, e o admin-console reprova o
 * catálogo inteiro (marca "formato inválido") se ela sair desta forma. O que cada sistema muda é
 * só a LISTA, em `notification-catalog.ts`; este arquivo se copia como está.
 */

/** A rota que todo sistema publica, lida pelo admin-console com token de máquina. */
export const NOTIFICATION_CATALOG_PATH = '/api/v1/internal/notification-catalog';

/** O mesmo teto do admin-console: mais que isso é catálogo gerado por engano. */
export const MAX_CATALOG_EVENTS = 200;

/** `ticket.opened`, `permit.expiring`, `task.completed` — minúscula, com ponto. */
const EVENT_KEY_PATTERN = /^[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+$/;

export const catalogEventKeySchema = z
  .string()
  .trim()
  .max(80)
  .refine((value) => EVENT_KEY_PATTERN.test(value), {
    message: 'A chave do evento é minúscula, com ponto: ex.: ticket.opened',
  });

export const publishedCatalogEventSchema = z.object({
  key: catalogEventKeySchema,
  label: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).default(''),
  severity: notificationSeveritySchema,
});

export type PublishedCatalogEvent = z.infer<typeof publishedCatalogEventSchema>;

/** Chave repetida reprova o catálogo inteiro: qual das duas valeria seria sorte. */
export const publishedNotificationCatalogSchema = z.object({
  data: z.object({
    events: z
      .array(publishedCatalogEventSchema)
      .max(MAX_CATALOG_EVENTS)
      .refine((events) => new Set(events.map((event) => event.key)).size === events.length, {
        message: 'Cada chave de evento aparece uma vez só no catálogo',
      }),
  }),
});

export type PublishedNotificationCatalog = z.infer<typeof publishedNotificationCatalogSchema>;

/**
 * O catálogo deste sistema, na forma do contrato. Passa pelo schema de propósito: uma chave fora
 * do desenho na lista quebra aqui (e no teste), e não no admin-console, longe de quem a escreveu.
 */
export function publishedNotificationCatalog(
  catalog: Record<
    string,
    { label: string; description: string; severity: string }
  > = NOTIFICATION_CATALOG,
): PublishedNotificationCatalog {
  const events = Object.entries(catalog).map(([key, event]) => ({ key, ...event }));

  return publishedNotificationCatalogSchema.parse({ data: { events } });
}
