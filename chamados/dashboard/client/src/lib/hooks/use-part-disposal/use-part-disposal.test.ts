import { type Part } from '@template/shared/schemas/part.schema';
import { render, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-part-disposal-harness.test.svelte';
import { type PartDisposalModel } from './use-part-disposal.svelte';

vi.mock('$lib/api/disposals.api', () => ({ disposalsApi: { create: vi.fn() } }));
vi.mock('$lib/api/computers.api', () => ({ computersApi: { list: vi.fn() } }));
vi.mock('$lib/api/parts.api', () => ({
  partsApi: { list: vi.fn(), categories: vi.fn(), createCategory: vi.fn() },
}));
vi.mock('$lib/api/tickets.api', () => ({ ticketsApi: { list: vi.fn() } }));

const { disposalsApi } = await import('$lib/api/disposals.api');
const { computersApi } = await import('$lib/api/computers.api');
const { partsApi } = await import('$lib/api/parts.api');
const { ticketsApi } = await import('$lib/api/tickets.api');

const PART: Part = {
  id: 7,
  name: 'Monitor 24P 75hz',
  category: 'monitor',
  condition: 'new',
  balance: 4,
  createdAt: '2026-09-01T12:00:00.000Z',
  createdBy: 'ti@empresa.com.br',
  updatedAt: null,
  updatedBy: null,
};

function mountModel() {
  let model!: PartDisposalModel;
  const onSaved = vi.fn();
  render(Harness, {
    props: { part: PART, onSaved, onReady: (ready: PartDisposalModel) => (model = ready) },
  });

  return { model, onSaved };
}

describe('usePartDisposalModel', () => {
  beforeEach(() => {
    vi.mocked(disposalsApi.create).mockReset().mockResolvedValue({} as never);
    vi.mocked(computersApi.list).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
    });
    vi.mocked(partsApi.list).mockResolvedValue({
      items: [PART],
      total: 1,
      page: 1,
      pageSize: 200,
    });
    vi.mocked(partsApi.categories).mockResolvedValue([{ value: 'monitor', label: 'Monitor' }]);
    vi.mocked(partsApi.createCategory).mockResolvedValue({ value: 'Fonte', label: 'Fonte' });
    vi.mocked(ticketsApi.list).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
    });
  });

  // feliz
  it('prefills defaults for the chosen deposit part and notifies onSaved after creating', async () => {
    const { model, onSaved } = mountModel();

    expect(model.data.defaults).toEqual({ origin: 'part', partId: 7, lockOrigin: true });
    expect(model.data.parts[0]?.value).toBe('7');

    model.actions.onConfirm({
      origin: 'part',
      partId: 7,
      quantity: 1,
      type: 'scrap',
      reason: 'Tela trincada',
    });

    await waitFor(() => expect(disposalsApi.create).toHaveBeenCalledOnce());
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  });

  // triste
  it('exposes the error message without calling onSaved when disposal fails', async () => {
    vi.mocked(disposalsApi.create).mockRejectedValueOnce(new ApiError(422, 'Saldo insuficiente.'));
    const { model, onSaved } = mountModel();

    model.actions.onConfirm({
      origin: 'part',
      partId: 7,
      quantity: 9,
      type: 'scrap',
      reason: 'Tela trincada',
    });

    await waitFor(() => expect(model.state.error).toBe('Saldo insuficiente.'));
    expect(onSaved).not.toHaveBeenCalled();
  });
});
