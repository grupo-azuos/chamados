import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
import { render, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-ticket-disposals-harness.test.svelte';
import { type TicketDisposalsModel } from './use-ticket-disposals.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/api/disposals.api', () => ({
  disposalsApi: { list: vi.fn(), create: vi.fn(), revert: vi.fn() },
}));
vi.mock('$lib/api/computers.api', () => ({ computersApi: { list: vi.fn() } }));
vi.mock('$lib/api/parts.api', () => ({
  partsApi: { list: vi.fn(), categories: vi.fn(), createCategory: vi.fn() },
}));
vi.mock('$lib/api/tickets.api', () => ({ ticketsApi: { list: vi.fn() } }));

const { disposalsApi } = await import('$lib/api/disposals.api');
const { computersApi } = await import('$lib/api/computers.api');
const { partsApi } = await import('$lib/api/parts.api');
const { ticketsApi } = await import('$lib/api/tickets.api');
const { goto } = await import('$app/navigation');
const { page: routePage } = await import('$app/state');

const ENTRY: DisposalEntry = {
  key: 'manual:31',
  origin: 'manual',
  recordId: 31,
  name: 'Fonte ATX 500W',
  code: null,
  category: 'other',
  quantity: 1,
  type: 'scrap',
  reason: 'Curto após queda de energia',
  department: null,
  responsibleId: null,
  responsibleName: null,
  computerKind: null,
  computerId: 5,
  computerLabel: 'Computador 05',
  partId: null,
  partName: null,
  ticketId: 18,
  ticketProtocol: 'CH-0018',
  canRevert: true,
  disposedAt: '2026-10-15T10:00:00.000Z',
  createdBy: 'ti@empresa.com.br',
};

const TICKET = {
  id: 18,
  protocol: 'CH-0018',
  description: 'Trocar fonte queimada',
  computerId: 5,
};

function mountModel(): TicketDisposalsModel {
  let model!: TicketDisposalsModel;
  render(Harness, {
    props: { ticket: TICKET, onReady: (ready: TicketDisposalsModel) => (model = ready) },
  });

  return model;
}

describe('useTicketDisposalsModel', () => {
  beforeEach(() => {
    routePage.data = { user: { role: 'superadmin' } };
    vi.mocked(disposalsApi.list).mockReset().mockResolvedValue([ENTRY]);
    vi.mocked(disposalsApi.create).mockReset().mockResolvedValue(ENTRY);
    vi.mocked(disposalsApi.revert).mockReset().mockResolvedValue(undefined);
    vi.mocked(computersApi.list).mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 200 });
    vi.mocked(partsApi.list).mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 200 });
    vi.mocked(partsApi.categories).mockResolvedValue([{ value: 'other', label: 'Outro' }]);
    vi.mocked(partsApi.createCategory).mockResolvedValue({ value: 'Cabo', label: 'Cabo' });
    vi.mocked(ticketsApi.list).mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 200 });
    vi.mocked(goto).mockClear();
  });

  // feliz
  it('loads ticket-scoped disposals, prefills ticket/computer defaults, creates and reverts', async () => {
    const model = mountModel();
    await waitFor(() => expect(model.state.isLoading).toBe(false));

    expect(disposalsApi.list).toHaveBeenCalledWith({ ticketId: 18 });
    expect(model.data.entries).toEqual([ENTRY]);
    expect(model.data.defaults).toEqual({ ticketId: 18, computerId: 5 });

    model.actions.onRegister();
    expect(model.state.isRegistering).toBe(true);
    model.actions.onConfirmDisposal({
      origin: 'manual',
      name: 'Cabo de força',
      category: 'other',
      quantity: 1,
      type: 'scrap',
      reason: 'Derretido',
      ticketId: 18,
    });
    await waitFor(() => expect(disposalsApi.create).toHaveBeenCalledOnce());
    await waitFor(() => expect(model.state.isRegistering).toBe(false));

    model.actions.onAskRevert(ENTRY);
    model.actions.onConfirmRevert();
    await waitFor(() => expect(disposalsApi.revert).toHaveBeenCalledWith('manual', 31));

    model.actions.onOpenDisposal();
    expect(goto).toHaveBeenCalledWith('/infra/disposal');
  });

  // triste
  it('blocks registration for read-only users and surfaces revert failures', async () => {
    routePage.data = { user: { role: 'user', roles: { infra: 'user' } } };
    const model = mountModel();
    await waitFor(() => expect(model.state.isLoading).toBe(false));

    model.actions.onRegister();
    expect(model.state.isRegistering).toBe(false);

    vi.mocked(disposalsApi.revert).mockRejectedValueOnce(new ApiError(422, 'Bloqueado.'));
    model.actions.onAskRevert(ENTRY);
    model.actions.onConfirmRevert();
    await waitFor(() => expect(model.state.actionError).toBe('Bloqueado.'));
  });
});
