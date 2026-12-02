import { boardDrillSchema, drillParam } from '@template/shared/schemas/board-drill.schema';
import { type MaintenanceQuote } from '@template/shared/schemas/maintenance-quote.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-maintenance-quote-list-harness.test.svelte';
import { type MaintenanceQuoteListModel } from './use-maintenance-quote-list.svelte';

vi.mock('$lib/api/maintenance-quotes.api', () => ({
  maintenanceQuotesApi: { list: vi.fn(), remove: vi.fn() },
}));

const { maintenanceQuotesApi } = await import('$lib/api/maintenance-quotes.api');

/* O endereço da tela: com `?drill=`, a lista veio de um clique no Painel. */
const address = vi.hoisted(() => ({ search: '' }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL(`http://localhost/maintenance/quotes${address.search}`);
    },
  },
}));

const DRILL = boardDrillSchema.parse({
  source: 'quotes',
  groupBy: 'status',
  filterId: null,
  key: 'pending',
  label: 'Pendente',
  title: 'Orçamentos por situação',
});

function openFromBoard() {
  address.search = `?drill=${encodeURIComponent(drillParam(DRILL))}`;
}

function quote(over: Partial<MaintenanceQuote> = {}): MaintenanceQuote {
  return {
    id: 1,
    supplier: 'Clima Norte Refrigeração',
    description: 'Limpeza e recarga de gás dos aparelhos de ar-condicionado',
    kind: 'service',
    amountCents: 96000,
    quotedOn: '2026-10-02',
    status: 'pending',
    note: null,
    attachmentUrl: null,
    attachmentName: null,
    createdAt: '2026-10-02T12:00:00.000Z',
    createdBy: 'manutencao@azuos.local',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...over,
  };
}

function page(items: MaintenanceQuote[], total = items.length) {
  return { items, total, page: 1, pageSize: 200 };
}

function mountModel(): MaintenanceQuoteListModel {
  let model!: MaintenanceQuoteListModel;
  render(Harness, { props: { onReady: (ready: MaintenanceQuoteListModel) => (model = ready) } });

  return model;
}

beforeEach(() => {
  vi.mocked(maintenanceQuotesApi.list)
    .mockReset()
    .mockResolvedValue(page([quote(), quote({ id: 2, amountCents: 354000 })]));
  vi.mocked(maintenanceQuotesApi.remove).mockReset().mockResolvedValue(undefined);
});

describe('useMaintenanceQuoteListModel', () => {
  // feliz
  it('lists the quotes and adds up how much they sum', async () => {
    const model = mountModel();

    await waitFor(() => expect(model.data.quotes).toHaveLength(2));
    expect(model.data.amountCents).toBe(450000);
  });

  it('filters on screen by the card, the kind and the search, adding up only what is left', async () => {
    vi.mocked(maintenanceQuotesApi.list).mockResolvedValue(
      page([quote(), quote({ id: 2, amountCents: 354000, status: 'approved', kind: 'product' })]),
    );
    const model = mountModel();
    await waitFor(() => expect(model.data.quotes).toHaveLength(2));

    model.actions.onCardToggle('approved');
    flushSync();
    expect(model.data.quotes.map((row) => row.id)).toEqual([2]);
    expect(model.data.amountCents).toBe(354000);

    model.actions.onClearAll();
    model.actions.onFeaturedChange('product');
    flushSync();
    expect(model.data.quotes.map((row) => row.id)).toEqual([2]);
    expect(maintenanceQuotesApi.list).toHaveBeenCalledTimes(1);
  });

  it('also searches the server when the list came cut', async () => {
    vi.mocked(maintenanceQuotesApi.list).mockResolvedValue(page([quote()], 300));
    const model = mountModel();
    await waitFor(() => expect(model.state.isTruncated).toBe(true));

    model.actions.onSearchChange('ar condicionado');
    flushSync();

    await waitFor(() =>
      expect(maintenanceQuotesApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'condicionado' }),
      ),
    );
  });

  /* Excluir é irreversível: primeiro a pergunta, só depois a chamada. */
  it('only deletes after the confirmation', async () => {
    const model = mountModel();
    await waitFor(() => expect(model.data.quotes).toHaveLength(2));

    model.actions.onAskDelete(quote());
    expect(model.data.deleting?.id).toBe(1);
    expect(maintenanceQuotesApi.remove).not.toHaveBeenCalled();

    model.actions.onConfirmDelete();

    await waitFor(() => expect(maintenanceQuotesApi.remove).toHaveBeenCalledWith(1));
    await waitFor(() => expect(model.data.deleting).toBeNull());
  });

  it('forgets the quote when the deletion is cancelled', async () => {
    const model = mountModel();
    await waitFor(() => expect(model.data.quotes).toHaveLength(2));

    model.actions.onAskDelete(quote());
    model.actions.onCancelDelete();

    expect(model.data.deleting).toBeNull();
    expect(maintenanceQuotesApi.remove).not.toHaveBeenCalled();
  });

  // triste
  /* Vazio só é vazio DEPOIS que a consulta terminou. */
  it('does not say there is no quote while it is still loading', () => {
    const model = mountModel();

    expect(model.state.isLoading).toBe(true);
    expect(model.state.isEmpty).toBe(false);
  });

  it('separates empty from hidden by a filter', async () => {
    vi.mocked(maintenanceQuotesApi.list).mockResolvedValue(page([]));
    const model = mountModel();

    await waitFor(() => expect(model.state.isEmpty).toBe(true));
    expect(model.state.isFilteredOut).toBe(false);

    vi.mocked(maintenanceQuotesApi.list).mockResolvedValue(page([quote()]));
    const filtered = mountModel();
    await waitFor(() => expect(filtered.data.quotes).toHaveLength(1));
    filtered.actions.onCardToggle('rejected');
    flushSync();

    expect(filtered.state.isFilteredOut).toBe(true);
    expect(filtered.state.isEmpty).toBe(false);
  });

  it('says when the list came shorter than what matched', async () => {
    vi.mocked(maintenanceQuotesApi.list).mockResolvedValue(page([quote()], 300));
    const model = mountModel();

    await waitFor(() => expect(model.state.isTruncated).toBe(true));
  });

  it('shows the reason when the list fails', async () => {
    vi.mocked(maintenanceQuotesApi.list).mockRejectedValue(
      new ApiError(500, 'Não consegui falar com o servidor.'),
    );
    const model = mountModel();

    await waitFor(() => expect(model.state.error).toBe('Não consegui falar com o servidor.'));
  });

  /* A falha da exclusão fica NA TELA, com o motivo, e o orçamento continua esperando. */
  it('keeps the question open when the deletion fails, with the reason', async () => {
    vi.mocked(maintenanceQuotesApi.remove).mockRejectedValue(
      new ApiError(403, 'Seu cargo em Manutenção só permite consultar.'),
    );
    const model = mountModel();
    await waitFor(() => expect(model.data.quotes).toHaveLength(2));

    model.actions.onAskDelete(quote());
    model.actions.onConfirmDelete();

    await waitFor(() =>
      expect(model.state.deleteError).toBe('Seu cargo em Manutenção só permite consultar.'),
    );
    expect(model.data.deleting?.id).toBe(1);
  });

  it('does nothing when the confirmation comes without a quote (edge case)', () => {
    const model = mountModel();

    model.actions.onConfirmDelete();

    expect(maintenanceQuotesApi.remove).not.toHaveBeenCalled();
  });
});

describe('with a board cut', () => {
  beforeEach(() => {
    address.search = '';
  });

  // feliz
  it('sends the board cut to the server and shows what it narrowed', async () => {
    openFromBoard();
    const model = mountModel();

    await waitFor(() =>
      expect(maintenanceQuotesApi.list).toHaveBeenCalledWith(
        expect.objectContaining({ drill: expect.objectContaining({ key: 'pending' }) }),
      ),
    );
    expect(model.data.drillBanner?.summary[0]).toBe(DRILL.title);
  });

  // triste
  it('calls an empty cut a filtered-out list, not an empty one', async () => {
    openFromBoard();
    vi.mocked(maintenanceQuotesApi.list).mockResolvedValue(page([]));
    const model = mountModel();

    await waitFor(() => expect(model.state.isFilteredOut).toBe(true));
    expect(model.state.isEmpty).toBe(false);
  });

  // triste
  it('opens without a cut or a banner when the address has none', async () => {
    const model = mountModel();

    await waitFor(() => expect(maintenanceQuotesApi.list).toHaveBeenCalled());
    expect(vi.mocked(maintenanceQuotesApi.list).mock.calls[0]?.[0]).toMatchObject({
      drill: undefined,
    });
    expect(model.data.drillBanner).toBeNull();
  });
});
