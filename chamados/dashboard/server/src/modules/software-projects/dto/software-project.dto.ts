import {
  createSoftwareProjectDeliverableSchema,
  createSoftwareProjectSchema,
  createSoftwareProjectStatusSchema,
  softwareDeliverableSearchQuerySchema,
  softwareProjectDeliverableOptionPageSchema,
  softwareProjectDeliverableOptionSchema,
  softwareProjectDeliverableSchema,
  softwareProjectListQuerySchema,
  softwareProjectSchema,
  softwareProjectStatusOptionSchema,
  updateSoftwareProjectDeliverableSchema,
  updateSoftwareProjectSchema,
} from '@template/shared/schemas/software-project.schema';
import {
  softwareTimelineListQuerySchema,
  softwareTimelineEventSchema,
} from '@template/shared/schemas/software-timeline.schema';
import {
  createSoftwareScheduleEventSchema,
  softwareScheduleEventSchema,
  softwareScheduleOptionPageSchema,
  softwareScheduleOptionSchema,
  softwareScheduleQuerySchema,
  softwareScheduleSearchQuerySchema,
  updateSoftwareScheduleEventSchema,
} from '@template/shared/schemas/software-schedule.schema';
import { softwareDashboardSchema } from '@template/shared/schemas/software-dashboard.schema';
import {
  projectMapSchema,
  supportProjectMapQuerySchema,
  supportSystemSchema,
  projectMapQuerySchema,
} from '@template/shared/schemas/project-map.schema';
import { createZodDto } from '../../../lib/http/zod-dto';
import { z } from 'zod';

export class SoftwareProjectDto extends createZodDto(softwareProjectSchema) {}
export class CreateSoftwareProjectDto extends createZodDto(createSoftwareProjectSchema) {}
export class UpdateSoftwareProjectDto extends createZodDto(updateSoftwareProjectSchema) {}
export class CreateSoftwareProjectStatusDto extends createZodDto(createSoftwareProjectStatusSchema) {}
export class SoftwareProjectStatusOptionDto extends createZodDto(softwareProjectStatusOptionSchema) {}
export class SoftwareProjectListQueryDto extends createZodDto(softwareProjectListQuerySchema) {}
export class SoftwareProjectDeliverableDto extends createZodDto(softwareProjectDeliverableSchema) {}
export class SoftwareProjectDeliverableOptionDto extends createZodDto(
  softwareProjectDeliverableOptionSchema,
) {}
export class SoftwareProjectDeliverableOptionPageDto extends createZodDto(
  softwareProjectDeliverableOptionPageSchema,
) {}
export class SoftwareDeliverableSearchQueryDto extends createZodDto(
  softwareDeliverableSearchQuerySchema,
) {}
export class CreateSoftwareProjectDeliverableDto extends createZodDto(
  createSoftwareProjectDeliverableSchema,
) {}
export class UpdateSoftwareProjectDeliverableDto extends createZodDto(
  updateSoftwareProjectDeliverableSchema,
) {}

export class SoftwareProjectListResponseDto extends createZodDto(
  z.object({
    items: z.array(softwareProjectSchema),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  }),
) {}

export class SoftwareTimelineEventDto extends createZodDto(softwareTimelineEventSchema) {}
export class SoftwareTimelineListQueryDto extends createZodDto(softwareTimelineListQuerySchema) {}

export class SoftwareTimelineListResponseDto extends createZodDto(
  z.object({
    items: z.array(softwareTimelineEventSchema),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  }),
) {}

export class SoftwareScheduleEventDto extends createZodDto(softwareScheduleEventSchema) {}
export class CreateSoftwareScheduleEventDto extends createZodDto(
  createSoftwareScheduleEventSchema,
) {}
export class UpdateSoftwareScheduleEventDto extends createZodDto(
  updateSoftwareScheduleEventSchema,
) {}
export class SoftwareScheduleQueryDto extends createZodDto(softwareScheduleQuerySchema) {}
export class SoftwareScheduleOptionDto extends createZodDto(softwareScheduleOptionSchema) {}
export class SoftwareScheduleOptionPageDto extends createZodDto(
  softwareScheduleOptionPageSchema,
) {}
export class SoftwareScheduleSearchQueryDto extends createZodDto(
  softwareScheduleSearchQuerySchema,
) {}

export class SoftwareDashboardDto extends createZodDto(softwareDashboardSchema) {}
export class ProjectMapQueryDto extends createZodDto(projectMapQuerySchema) {}
export class ProjectMapDto extends createZodDto(projectMapSchema) {}
export class SupportProjectMapQueryDto extends createZodDto(supportProjectMapQuerySchema) {}
export class SupportSystemDto extends createZodDto(supportSystemSchema) {}
