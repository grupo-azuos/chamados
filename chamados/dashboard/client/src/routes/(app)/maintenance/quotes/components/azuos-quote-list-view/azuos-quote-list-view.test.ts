import { type MaintenanceQuote } from '@template/shared/schemas/maintenance-quote.schema';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import QuoteListView, { quotePanelFields, quoteSummaryOf } from './azuos-quote-list-view.svelte';

function quote(overrides: Partial<MaintenanceQuote> = {}): MaintenanceQuote {
  return {
    id: 1,
    supplier: 'Clima Norte Refrigeração',
    description: 'Limpeza e recarga de gás dos aparelhos de ar-condicionado',
    kind: 'service',
    amountCents: 96000,
    quotedOn: '2026-10-02',
    status: 'pending',
    note: 'Inclui a troca do filtro.',
    attachmentUrl: 'https://r2.exemplo/doc?assinatura',
    attachmentName: 'orcamento-clima-norte.pdf',
    createdAt: '2026-10-02T12:00:00.000Z',
    createdBy: 'manutencao@azuos.local',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...overrides,
  };
}

function setup(
  over: {
    quotes?: MaintenanceQuote[];
    layout?: 'card' | 'table';
    deleting?: MaintenanceQuote | null;
    state?: Partial<typeof SETTLED_DATA_VIEW>;
  } = {},
) {
  const quotes = over.quotes ?? [
    quote(),
    quote({ id: 2, supplier: 'Móveis Exemplo', attachmentUrl: null }),
  ];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onRetry: vi.fn(),
    onRegister: vi.fn(),
    onEdit: vi.fn(),
    onAskDelete: vi.fn(),
    onCancelDelete: vi.fn(),
    onConfirmDelete: vi.fn(),
  };
  render(QuoteListView, {
    props: {
      data: {
        quotes,
        visibleQuotes: quotes,
        amountCents: 192000,
        suppliers: ['Clima Norte Refrigeração'],
        authors: [],
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', quotes.length),
          cardCounts: { pending: 2, approved: 0, rejected: 0, 'without-document': 1 },
          indicatorCounts: { recent: 0, 'with-note': 2 },
        }),
        deleting: over.deleting ?? null,
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosQuoteListView', () => {
  // feliz
  it('shows how many and how much, and filters by the status card', async () => {
    const actions = setup();

    expect(screen.getByText('2 orçamentos · R$ 1.920,00')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Pendentes 2/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('pending');
  });

  // feliz
  it('offers the supplier, who touched it (with the photo) and the date in the panel', () => {
    expect(quotePanelFields({}, ['A'], []).map((field) => [field.key, field.control])).toEqual([
      ['supplier', 'select'],
      ['author', 'person'],
      ['quotedIn', 'select'],
    ]);
    expect(quoteSummaryOf(1, 100)).toBe('1 orçamento · R$ 1,00');
  });

  // feliz
  it('opens the correction from the card and keeps both document actions', async () => {
    const actions = setup();

    await userEvent.click(
      screen.getByRole('button', { name: /Editar o orçamento de Clima Norte/ }),
    );
    expect(actions.onEdit).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0);
  });

  // feliz
  it('opens the correction from the whole table row, and deletes from its menu', async () => {
    const actions = setup({ layout: 'table' });

    await userEvent.click(
      screen.getByRole('row', { name: 'Editar o orçamento de Móveis Exemplo' }),
    );
    expect(actions.onEdit).toHaveBeenCalledOnce();
    const row = screen.getByRole('row', { name: 'Editar o orçamento de Móveis Exemplo' });
    expect(within(row).getByText('Sem documento')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Ações do orçamento de Móveis Exemplo' }),
    );
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Excluir' }));
    expect(actions.onAskDelete).toHaveBeenCalledOnce();
  });

  // triste
  it('says nothing was saved yet, and offers to save the first one', async () => {
    const actions = setup({ quotes: [], state: { isEmpty: true } });

    expect(screen.getByText('Nenhum orçamento guardado ainda')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Guardar orçamento' }).at(-1)!);
    expect(actions.onRegister).toHaveBeenCalled();
  });

  // triste
  it('names the supplier in the deletion question, and warns about a cut list', () => {
    setup({ deleting: quote(), state: { isTruncated: true } });

    expect(
      screen.getByText(/O orçamento de "Clima Norte Refrigeração" sai da lista/),
    ).toBeInTheDocument();
    expect(screen.getByText(/A lista mostra os orçamentos mais recentes/)).toBeInTheDocument();
  });
});
