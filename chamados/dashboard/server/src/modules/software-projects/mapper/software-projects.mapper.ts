import { parseGitHubRepo } from '@template/shared/domain/software-project.util';
import {
  type CreateSoftwareProjectDeliverableInput,
  type CreateSoftwareProjectInput,
  type SoftwareProject,
  type SoftwareProjectDeliverable,
  type UpdateSoftwareProjectDeliverableInput,
  type UpdateSoftwareProjectInput,
} from '@template/shared/schemas/software-project.schema';
import { type SoftwareScheduleEvent } from '@template/shared/schemas/software-schedule.schema';
import { type SoftwareTimelineEvent } from '@template/shared/schemas/software-timeline.schema';

import { toArchive } from '../../../lib/db/archive.util';
import { setIfDefined } from '../../../lib/db/partial-update.util';
import {
  type SoftwareProjectDeliverableInsert,
  type SoftwareProjectDeliverableRow,
} from '../../../lib/db/schema/software-project-deliverables.schema';
import {
  type SoftwareProjectInsert,
  type SoftwareProjectRow,
} from '../../../lib/db/schema/software-projects.schema';
import { type SoftwareScheduleEventRow } from '../../../lib/db/schema/software-schedule-events.schema';
import { type SoftwareTimelineEventRow } from '../../../lib/db/schema/software-timeline-events.schema';

function resolveRepoMeta(
  repositoryUrl: string,
  githubRepoOwner?: string | null,
  githubRepoName?: string | null,
) {
  const parsedRepo = parseGitHubRepo(repositoryUrl);
  return {
    owner: githubRepoOwner ?? parsedRepo?.owner ?? null,
    name: githubRepoName ?? parsedRepo?.repo ?? null,
  };
}

function toNullableIsoString(date?: Date | null): string | null {
  if (!date) return null;
  return date.toISOString();
}

export function toSoftwareProject(
  row: SoftwareProjectRow,
  openTicketsCount = 0,
  pullRequestsCount = 0,
): SoftwareProject {
  const repoMeta = resolveRepoMeta(row.repositoryUrl, row.githubRepoOwner, row.githubRepoName);

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    repositoryUrl: row.repositoryUrl,
    status: row.status,
    color: row.color,
    githubRepoOwner: repoMeta.owner,
    githubRepoName: repoMeta.name,
    responsibleId: row.responsibleId,
    responsibleName: row.responsibleName,
    targetDate: row.targetDate ?? null,
    currentFocus: row.currentFocus ?? null,
    openTicketsCount,
    pullRequestsCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: toNullableIsoString(row.updatedAt),
    archive: toArchive(row),
  };
}

/** Quem responde pelo sistema, já conferido pelo service: o id e o nome do cadastro. */
export type ProjectResponsible = { id: string; name: string };

function nullableTrim(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function toSoftwareProjectInsert(
  input: CreateSoftwareProjectInput,
  actorEmail: string,
  responsible: ProjectResponsible | null = null,
): SoftwareProjectInsert {
  const parsedRepo = parseGitHubRepo(input.repositoryUrl);

  return {
    name: input.name.trim(),
    description: nullableTrim(input.description),
    repositoryUrl: input.repositoryUrl.trim(),
    status: input.status,
    color: input.color,
    githubRepoOwner: parsedRepo?.owner ?? null,
    githubRepoName: parsedRepo?.repo ?? null,
    ...responsibleColumns(responsible),
    targetDate: input.targetDate ?? null,
    currentFocus: nullableTrim(input.currentFocus),
    createdBy: actorEmail,
  };
}

/* As duas colunas do responsável — nulas juntas quando não há ninguém. */
function responsibleColumns(
  responsible: ProjectResponsible | null,
): Pick<SoftwareProjectInsert, 'responsibleId' | 'responsibleName'> {
  if (!responsible) return { responsibleId: null, responsibleName: null };

  return { responsibleId: responsible.id, responsibleName: responsible.name };
}

/* `undefined`: o corpo não falou do responsável, e ele fica como está. `null`: tirar. */
function applyResponsibleUpdate(
  update: Partial<SoftwareProjectInsert>,
  responsible: ProjectResponsible | null | undefined,
): void {
  if (responsible === undefined) return;
  Object.assign(update, responsibleColumns(responsible));
}

function applyNullableTextUpdate<K extends string>(
  update: Record<string, unknown>,
  key: K,
  value?: string | null,
): void {
  if (value === undefined) return;
  update[key] = value?.trim() ? value.trim() : null;
}

function applyRepositoryUpdate(
  update: Partial<SoftwareProjectInsert>,
  repositoryUrl?: string,
): void {
  if (repositoryUrl === undefined) return;
  const trimmed = repositoryUrl.trim();
  update.repositoryUrl = trimmed;
  const parsed = parseGitHubRepo(trimmed);
  update.githubRepoOwner = parsed?.owner ?? null;
  update.githubRepoName = parsed?.repo ?? null;
}

export function toSoftwareProjectUpdate(
  input: UpdateSoftwareProjectInput,
  actorEmail: string,
  now: Date = new Date(),
  responsible?: ProjectResponsible | null,
): Partial<SoftwareProjectInsert> {
  const update: Partial<SoftwareProjectInsert> = {
    updatedAt: now,
    updatedBy: actorEmail,
  };

  setIfDefined(update, 'name', input.name?.trim());
  applyNullableTextUpdate(update, 'description', input.description);
  applyRepositoryUpdate(update, input.repositoryUrl);
  setIfDefined(update, 'status', input.status);
  setIfDefined(update, 'color', input.color);
  applyResponsibleUpdate(update, responsible);
  if (input.targetDate !== undefined) update.targetDate = input.targetDate ?? null;
  applyNullableTextUpdate(update, 'currentFocus', input.currentFocus);

  return update;
}

export function toSoftwareProjectDeliverable(
  row: SoftwareProjectDeliverableRow,
): SoftwareProjectDeliverable {
  return {
    id: row.id,
    projectId: row.projectId,
    title: row.title,
    description: row.description,
    status: row.status,
    dueDate: row.dueDate ?? null,
    ownerId: row.ownerId ?? null,
    ownerName: row.ownerName ?? null,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: toNullableIsoString(row.updatedAt),
    archive: toArchive(row),
  };
}

function ownerColumns(
  owner: ProjectResponsible | null,
): Pick<SoftwareProjectDeliverableInsert, 'ownerId' | 'ownerName'> {
  return {
    ownerId: owner?.id ?? null,
    ownerName: owner?.name ?? null,
  };
}

export function toSoftwareProjectDeliverableInsert(
  projectId: number,
  input: CreateSoftwareProjectDeliverableInput,
  actorEmail: string,
  position: number,
  owner: ProjectResponsible | null = null,
): SoftwareProjectDeliverableInsert {
  return {
    projectId,
    title: input.title.trim(),
    description: nullableTrim(input.description),
    status: input.status ?? 'planned',
    dueDate: input.dueDate ?? null,
    ...ownerColumns(owner),
    position: input.position ?? position,
    createdBy: actorEmail,
  };
}

export function toSoftwareProjectDeliverableUpdate(
  input: UpdateSoftwareProjectDeliverableInput,
  actorEmail: string,
  now: Date = new Date(),
  owner?: ProjectResponsible | null,
): Partial<SoftwareProjectDeliverableInsert> {
  const update: Partial<SoftwareProjectDeliverableInsert> = {
    updatedAt: now,
    updatedBy: actorEmail,
  };

  setIfDefined(update, 'title', input.title?.trim());
  applyNullableTextUpdate(update, 'description', input.description);
  setIfDefined(update, 'status', input.status);
  if (input.dueDate !== undefined) update.dueDate = input.dueDate ?? null;
  setIfDefined(update, 'position', input.position);
  if (owner !== undefined) {
    update.ownerId = owner?.id ?? null;
    update.ownerName = owner?.name ?? null;
  }

  return update;
}

export function toSoftwareTimelineEvent(
  row: SoftwareTimelineEventRow,
  projectName?: string,
): SoftwareTimelineEvent {
  return {
    id: row.id,
    projectId: row.projectId,
    projectName: projectName ?? null,
    type: row.type,
    externalId: row.externalId,
    title: row.title,
    description: row.description,
    url: row.url,
    author: row.author,
    authorName: row.authorName,
    coAuthors: row.coAuthors ?? [],
    status: row.status,
    eventDate: row.eventDate.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export function toSoftwareScheduleEvent(
  row: SoftwareScheduleEventRow,
  projectName?: string,
): SoftwareScheduleEvent {
  return {
    id: row.id,
    projectId: row.projectId,
    projectName: projectName ?? null,
    kind: row.kind,
    title: row.title,
    category: row.category,
    color: row.color,
    date: row.date,
    startTime: row.startTime,
    endTime: row.endTime,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    createdById: row.createdById ?? null,
    createdByEmail: row.createdBy,
    /* Agendamento antigo não tem o nome: mostra o e-mail, que identifica do mesmo jeito. */
    createdByName: row.createdByName ?? row.createdBy,
    archive: toArchive(row),
  };
}
