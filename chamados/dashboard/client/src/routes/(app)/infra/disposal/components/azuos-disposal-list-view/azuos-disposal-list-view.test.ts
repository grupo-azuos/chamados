import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import DisposalListView, {
  disposalOriginField,
  disposalPanelFields,
} from './azuos-disposal-list-view.svelte';

const PC_ENTRY: DisposalEntry = {
  key: 'computer:9',
  origin: 'computer',
  recordId: 9,
  name: 'Recepção — micro do balcão',
  code: 'RECEPCAO-09',
  category: 'desktop',
  quantity: 1,
  type: 'defect',
  reason: 'Fonte queimada.',
  department: 'Financeiro',
  responsibleId: 'person-ana',
  responsibleName: 'Ana Exemplo',
  computerKind: 'desktop',
  computerId: 9,
  computerLabel: 'Recepção — micro do balcão',
  partId: null,
  partName: null,
  ticketId: 12,
  ticketProtocol: 'CH-0012',
  canRevert: true,
  disposedAt: '2026-08-09T12:00:00.000Z',
  createdBy: 'suporte@empresa.com.br',
};

const PART_ENTRY: DisposalEntry = {
  ...PC_ENTRY,
  key: 'part:14',
  origin: 'part',
  recordId: 14,
  name: 'Monitor 24P 75hz',
  code: 'Monitor',
  category: 'monitor',
  quantity: 2,
  type: 'scrap',
  reason: 'Tela trincada.',
  department: null,
  responsibleId: null,
  responsibleName: null,
  computerKind: null,
  computerId: null,
  computerLabel: null,
  partId: 7,
  partName: 'Monitor 24P 75hz',
};

function setup(
  over: {
    entries?: DisposalEntry[];
    layout?: 'card' | 'table';
    restoring?: DisposalEntry | null;
    state?: Partial<typeof SETTLED_DATA_VIEW> & { actionError?: string | null; canRegister?: boolean };
  } = {},
) {
  const entries = over.entries ?? [PC_ENTRY, PART_ENTRY];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onRetry: vi.fn(),
    onOpenEntry: vi.fn(),
    onOpenComputer: vi.fn(),
    onOpenTicket: vi.fn(),
    onOpenParts: vi.fn(),
    onEdit: vi.fn(),
    onAskRestore: vi.fn(),
    onCancelRestore: vi.fn(),
    onConfirmRestore: vi.fn(),
    onRegister: vi.fn(),
  };
  render(DisposalListView, {
    props: {
      data: {
        entries,
        visibleEntries: entries,
        reasons: ['Com defeito', 'Lixo'],
        departments: ['Financeiro'],
        responsibles: [],
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', entries.length),
          cardCounts: { 'origin-computer': 1, 'origin-part': 1, month: 0, 'with-ticket': 2 },
          indicatorCounts: { 'origin-manual': 0, 'with-notes': 2, 'without-ticket': 0 },
        }),
        restoring: over.restoring ?? null,
      },
      state: { ...SETTLED_DATA_VIEW, canRegister: true, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosDisposalListView', () => {
  // feliz
  it('renders machine and stock entries with ticket link and filters by summary card', async () => {
    const actions = setup();

    expect(screen.getByText('Fonte queimada.')).toBeInTheDocument();
    expect(screen.getByText('Monitor 24P 75hz')).toBeInTheDocument();
    expect(screen.getByText('2 un.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /De Máquinas 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('origin-computer');
  });

  // feliz
  it('offers origin beside search and dynamic motivo, department, responsible and date in panel', () => {
    expect(disposalOriginField('part').value).toBe('part');
    expect(
      disposalPanelFields({}, ['Financeiro'], [], ['Placa queimada']).map((f) => [f.key, f.control]),
    ).toEqual([
      ['reasonType', 'select'],
      ['department', 'select'],
      ['responsible', 'person'],
      ['disposedIn', 'select'],
    ]);
  });

  // feliz
  it('opens the entry and asks before reverting via the action menu', async () => {
    const actions = setup({ entries: [PART_ENTRY] });

    await userEvent.click(screen.getByRole('button', { name: 'Ações de Monitor 24P 75hz' }));
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Estornar para o estoque' }),
    );
    expect(actions.onAskRestore).toHaveBeenCalledWith(PART_ENTRY);
  });

  // feliz
  it('opens the entry from the table row', async () => {
    const actions = setup({ entries: [PC_ENTRY], layout: 'table' });

    await userEvent.click(
      screen.getByRole('row', { name: 'Ver detalhes de Recepção — micro do balcão' }),
    );
    expect(actions.onOpenEntry).toHaveBeenCalledWith(PC_ENTRY);
  });

  // feliz
  it('offers Editar in the menu for manual items and calls onEdit', async () => {
    const manual: DisposalEntry = {
      ...PART_ENTRY,
      key: 'manual:31',
      origin: 'manual',
      recordId: 31,
      name: 'Fonte ATX 500W',
      partId: null,
      partName: null,
      ticketId: null,
      ticketProtocol: null,
    };
    const actions = setup({ entries: [manual] });

    await userEvent.click(screen.getByRole('button', { name: 'Ações de Fonte ATX 500W' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Editar' }));
    expect(actions.onEdit).toHaveBeenCalledWith(manual);
  });

  // feliz
  it('shows tailored revert dialog copy for stock parts', () => {
    setup({ entries: [PART_ENTRY], restoring: PART_ENTRY });

    expect(screen.getByText(/voltam para o saldo do estoque/)).toBeInTheDocument();
  });

  // triste
  it('explains how to register when empty and keeps revert failures visible', () => {
    setup({
      entries: [],
      state: { isEmpty: true, actionError: 'Reabra o chamado para desfazer.' },
    });

    expect(screen.getByText('Nenhum item descartado')).toBeInTheDocument();
    expect(screen.getByText('Reabra o chamado para desfazer.')).toBeInTheDocument();
  });
});
