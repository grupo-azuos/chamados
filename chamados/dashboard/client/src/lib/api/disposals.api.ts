import { type DisposalOrigin } from '@template/shared/domain/disposal.util';
import {
  type CreateDisposalInput,
  type DisposalEntry,
  type DisposalListQuery,
  type UpdateManualDisposalInput,
} from '@template/shared/schemas/disposal.schema';

import { apiRequest } from './http-client';

/** Chamadas da API unificada do Descarte de Infraestrutura (PCs, peças do depósito e itens livres). */
export const disposalsApi = {
  list: (query: Partial<DisposalListQuery> = {}) =>
    apiRequest<DisposalEntry[]>('/disposals', { query: { ...query } }),

  create: (body: CreateDisposalInput) =>
    apiRequest<DisposalEntry>('/disposals', { method: 'POST', body }),

  updateManual: (id: number, body: UpdateManualDisposalInput) =>
    apiRequest<DisposalEntry>(`/disposals/manual/${id}`, { method: 'PATCH', body }),

  revert: (origin: DisposalOrigin, recordId: number) =>
    apiRequest<void>(`/disposals/${origin}/${recordId}`, { method: 'DELETE' }),

  unarchive: (origin: DisposalOrigin, recordId: number) =>
    apiRequest<DisposalEntry>(`/disposals/${origin}/${recordId}/restore`, { method: 'POST' }),
};
