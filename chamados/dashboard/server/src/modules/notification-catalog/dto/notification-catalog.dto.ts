import { publishedNotificationCatalogSchema } from '@template/shared/schemas/notification-catalog.schema';

import { createZodDto } from '../../../lib/http/zod-dto';

/** Nasce do mesmo schema que o admin-console usa para conferir a resposta. */
export class PublishedNotificationCatalogDto extends createZodDto(
  publishedNotificationCatalogSchema,
) {}
