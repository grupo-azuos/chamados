import { drillParam } from '@template/shared/schemas/board-drill.schema';
import {
  type CreateSoftwareProjectDeliverableInput,
  type CreateSoftwareProjectInput,
  type SoftwareDeliverableSearchQuery,
  type SoftwareProject,
  type SoftwareProjectDeliverable,
  type SoftwareProjectDeliverableOptionPage,
  type SoftwareProjectListQuery,
  type SoftwareProjectStatusOption,
  type UpdateSoftwareProjectDeliverableInput,
  type UpdateSoftwareProjectInput,
} from '@template/shared/schemas/software-project.schema';
import { type Paginated } from '@template/shared/schemas/pagination.schema';

import { type ProjectMap, type SupportSystem } from '@template/shared/schemas/project-map.schema';
import { apiRequest } from './http-client';

/** Onde está o "Sincronizar todos", que roda no servidor por minutos. */
export type GithubSyncAllStatus = {
  isRunning: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  result: {
    projects: number;
    prs: number;
    issues: number;
    merges: number;
    failed: string[];
    message: string;
  } | null;
  error: string | null;
};

export const softwareProjectsApi = {
  statusOptions: () => apiRequest<SoftwareProjectStatusOption[]>('/software-projects/statuses'),
  registerStatus: (name: string) => apiRequest<SoftwareProjectStatusOption>('/software-projects/statuses', { method: 'POST', body: { name } }),
  /** O mapa dos projetos (os escolhidos, ou todos os em uso), no período e da pessoa. */
  map: (
    ids: readonly string[] = [],
    filter: { from?: string | null; to?: string | null; personId?: string } = {},
  ) =>
    apiRequest<ProjectMap>('/software-projects/map', {
      query: {
        ids: ids.length ? ids.join(',') : undefined,
        from: filter.from ?? undefined,
        to: filter.to ?? undefined,
        personId: filter.personId || undefined,
      },
    }),

  /** O andamento de todos os sistemas, na Central. */
  supportList: () => apiRequest<SupportSystem[]>('/support/systems'),

  /** O mapa de UM sistema na Central (quem pede chamado), no período e da pessoa. */
  supportMap: (
    id: number,
    filter: { from?: string | null; to?: string | null; personId?: string } = {},
  ) =>
    apiRequest<ProjectMap>(`/support/systems/${id}/map`, {
      query: {
        from: filter.from ?? undefined,
        to: filter.to ?? undefined,
        personId: filter.personId || undefined,
      },
    }),

  list: (query: Partial<SoftwareProjectListQuery> = {}) =>
    apiRequest<Paginated<SoftwareProject>>('/software-projects', {
      query: {
        drill: query.drill ? drillParam(query.drill) : undefined,
        page: query.page,
        pageSize: query.pageSize,
        search: query.search,
        status: query.status,
        archived: query.archived,
      },
    }),

  get: (id: number) => apiRequest<SoftwareProject>(`/software-projects/${id}`),

  create: (input: CreateSoftwareProjectInput) =>
    apiRequest<SoftwareProject>('/software-projects', {
      method: 'POST',
      body: input,
    }),

  update: (id: number, input: UpdateSoftwareProjectInput) =>
    apiRequest<SoftwareProject>(`/software-projects/${id}`, {
      method: 'PATCH',
      body: input,
    }),

  /** Exclui ARQUIVANDO: o sistema e o que é dele ficam, e `restore` o devolve. */
  remove: (id: number) =>
    apiRequest<void>(`/software-projects/${id}`, {
      method: 'DELETE',
    }),

  restore: (id: number) =>
    apiRequest<SoftwareProject>(`/software-projects/${id}/restore`, { method: 'POST' }),

  listDeliverables: (projectId: number) =>
    apiRequest<SoftwareProjectDeliverable[]>(`/software-projects/${projectId}/deliverables`),

  searchDeliverables: (query: Partial<SoftwareDeliverableSearchQuery> = {}) =>
    apiRequest<SoftwareProjectDeliverableOptionPage>('/software-projects/deliverables', {
      query: {
        search: query.search,
        projectId: query.projectId,
      },
    }),

  createDeliverable: (projectId: number, input: CreateSoftwareProjectDeliverableInput) =>
    apiRequest<SoftwareProjectDeliverable>(`/software-projects/${projectId}/deliverables`, {
      method: 'POST',
      body: input,
    }),

  updateDeliverable: (
    projectId: number,
    deliverableId: number,
    input: UpdateSoftwareProjectDeliverableInput,
  ) =>
    apiRequest<SoftwareProjectDeliverable>(
      `/software-projects/${projectId}/deliverables/${deliverableId}`,
      {
        method: 'PATCH',
        body: input,
      },
    ),

  removeDeliverable: (projectId: number, deliverableId: number) =>
    apiRequest<void>(`/software-projects/${projectId}/deliverables/${deliverableId}`, {
      method: 'DELETE',
    }),

  syncGithub: (id: number) =>
    apiRequest<{ synced: number; message: string }>(`/software-projects/${id}/sync-github`, {
      method: 'POST',
    }),

  /**
   * Todos os sistemas de uma vez. Leva minutos, então só DISPARA: a rodada segue no servidor e o
   * andamento sai em `syncAllGithubStatus`.
   */
  syncAllGithub: () =>
    apiRequest<GithubSyncAllStatus>('/software-projects/sync-github', { method: 'POST' }),

  syncAllGithubStatus: () => apiRequest<GithubSyncAllStatus>('/software-projects/sync-github'),
};
