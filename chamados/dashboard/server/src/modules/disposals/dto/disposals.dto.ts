import {
  createDisposalReasonSchema,
  createDisposalSchema,
  disposalEntrySchema,
  disposalListQuerySchema,
  disposalReasonOptionSchema,
  updateManualDisposalSchema,
} from '@template/shared/schemas/disposal.schema';

import { createZodDto } from '../../../lib/http/zod-dto';

/** Os DTOs nascem dos MESMOS schemas Zod que a web importa. */
export class DisposalEntryDto extends createZodDto(disposalEntrySchema) {}
export class CreateDisposalDto extends createZodDto(createDisposalSchema) {}
export class UpdateManualDisposalDto extends createZodDto(updateManualDisposalSchema) {}
export class DisposalListQueryDto extends createZodDto(disposalListQuerySchema) {}
export class DisposalReasonOptionDto extends createZodDto(disposalReasonOptionSchema) {}
export class CreateDisposalReasonDto extends createZodDto(createDisposalReasonSchema) {}
