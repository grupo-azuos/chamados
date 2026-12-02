import { type DisposalOrigin } from '@template/shared/domain/disposal.util';
import {
  type CreateDisposalInput,
  type DisposalEntry,
  type DisposalListQuery,
  type DisposalReasonOption,
  type UpdateManualDisposalInput,
} from '@template/shared/schemas/disposal.schema';

import { apiRequest } from './http-client';

/** Chamadas da API unificada do Descarte de Infraestrutura (máquinas, peças do estoque e itens livres). */
export const disposalsApi = {
  list: (query: Partial<DisposalListQuery> = {}) =>
    apiRequest<DisposalEntry[]>('/disposals', { query: { ...query } }),

  reasons: () => apiRequest<DisposalReasonOption[]>('/disposals/reasons'),

  createReason: (name: string) =>
    apiRequest<DisposalReasonOption>('/disposals/reasons', { method: 'POST', body: { name } }),

  create: (body: CreateDisposalInput) =>
    apiRequest<DisposalEntry>('/disposals', { method: 'POST', body }),

  updateManual: (id: number, body: UpdateManualDisposalInput) =>
    apiRequest<DisposalEntry>(`/disposals/manual/${id}`, { method: 'PATCH', body }),

  revert: (origin: DisposalOrigin, recordId: number) =>
    apiRequest<void>(`/disposals/${origin}/${recordId}`, { method: 'DELETE' }),

  unarchive: (origin: DisposalOrigin, recordId: number) =>
    apiRequest<DisposalEntry>(`/disposals/${origin}/${recordId}/restore`, { method: 'POST' }),
};
