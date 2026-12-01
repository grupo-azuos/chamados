import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TicketDisposalsSection from './azuos-ticket-disposals-section.svelte';

const ENTRY: DisposalEntry = {
  key: 'part:14',
  origin: 'part',
  recordId: 14,
  name: 'Monitor 24P 75hz',
  code: 'Monitor',
  category: 'monitor',
  quantity: 2,
  type: 'defect',
  reason: 'Tela trincada durante atendimento',
  department: null,
  responsibleId: null,
  responsibleName: null,
  computerKind: null,
  computerId: 5,
  computerLabel: 'Computador 05',
  partId: 7,
  partName: 'Monitor 24P 75hz',
  ticketId: 18,
  ticketProtocol: 'CH-0018',
  canRevert: true,
  disposedAt: '2026-10-15T12:00:00.000Z',
  createdBy: 'ti@empresa.com.br',
};

describe('AzuosTicketDisposalsSection', () => {
  // feliz
  it('lists linked disposals and triggers register, computer link, and revert actions', async () => {
    const actions = {
      onRegister: vi.fn(),
      onOpenDisposal: vi.fn(),
      onOpenComputer: vi.fn(),
      onRevert: vi.fn(),
    };
    const user = userEvent.setup();

    render(TicketDisposalsSection, {
      props: { data: { entries: [ENTRY] }, state: { canWrite: true }, actions },
    });

    expect(screen.getByText('Monitor 24P 75hz (2 un.)')).toBeInTheDocument();
    expect(screen.getByText('Tela trincada durante atendimento')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Registrar descarte' }));
    expect(actions.onRegister).toHaveBeenCalledOnce();

    await user.click(screen.getByRole('button', { name: /Máquina: Computador 05/ }));
    expect(actions.onOpenComputer).toHaveBeenCalledWith(5);

    await user.click(screen.getByRole('button', { name: 'Estornar' }));
    expect(actions.onRevert).toHaveBeenCalledWith(ENTRY);
  });

  // triste
  it('shows empty notice, hides write buttons for readers and surfaces errors', () => {
    render(TicketDisposalsSection, {
      props: {
        data: { entries: [] },
        state: { canWrite: false, error: 'Falha ao buscar descartes.' },
        actions: { onRegister: vi.fn(), onOpenDisposal: vi.fn(), onRevert: vi.fn() },
      },
    });

    expect(screen.getByText('Nenhum item descartado vinculado a este chamado.')).toBeInTheDocument();
    expect(screen.getByText('Falha ao buscar descartes.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Registrar descarte' })).not.toBeInTheDocument();
  });
});
