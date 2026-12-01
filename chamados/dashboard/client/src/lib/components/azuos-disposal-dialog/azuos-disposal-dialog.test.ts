import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DisposalDialog from './azuos-disposal-dialog.svelte';

function setup(over: { error?: string | null } = {}) {
  const actions = { onConfirm: vi.fn(), onCancel: vi.fn() };
  render(DisposalDialog, {
    props: {
      data: {
        computers: [{ value: '5', label: 'Computador 05', code: 'FIN-05', department: 'Financeiro' }],
        parts: [{ value: '7', label: 'Monitor 24P 75hz (3 na prateleira)', balance: 3 }],
        tickets: [{ value: '12', label: 'CH-0012 — Trocar monitor queimado' }],
      },
      state: { isOpen: true, error: over.error ?? null },
      actions,
    },
  });

  return actions;
}

describe('AzuosDisposalDialog', () => {
  // feliz
  it('registers a free manual disposal item with type and reason', async () => {
    const actions = setup();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Item livre' }));
    await user.type(screen.getByLabelText('Item descartado'), 'Fonte ATX 500W');
    await user.click(screen.getByRole('button', { name: 'Lixo' }));
    await user.type(screen.getByLabelText('Motivo'), 'Curto na placa');
    await user.click(screen.getByRole('button', { name: 'Cadastrar descarte' }));

    expect(actions.onConfirm).toHaveBeenCalledWith({
      origin: 'manual',
      name: 'Fonte ATX 500W',
      category: 'other',
      quantity: 1,
      type: 'scrap',
      reason: 'Curto na placa',
      computerId: null,
      partId: null,
      ticketId: null,
    });
  });

  // feliz
  it('switches to deposit part origin and validates quantity against stock', async () => {
    const actions = setup();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Depósito' }));
    await user.click(screen.getByRole('combobox', { name: 'Peça do depósito' }));
    await user.click(await screen.findByText('Monitor 24P 75hz (3 na prateleira)'));
    const qty = screen.getByLabelText('Quantidade');
    await user.clear(qty);
    await user.type(qty, '2');
    await user.type(screen.getByLabelText('Motivo'), 'Tela com defeito');
    await user.click(screen.getByRole('button', { name: 'Cadastrar descarte' }));

    expect(actions.onConfirm).toHaveBeenCalledWith({
      origin: 'part',
      partId: 7,
      quantity: 2,
      type: 'defect',
      reason: 'Tela com defeito',
      computerId: null,
      ticketId: null,
    });
  });

  // triste
  it('refuses submission when required fields are empty or stock is exceeded', async () => {
    const actions = setup({ error: 'Sem permissão para gravar.' });
    const user = userEvent.setup();

    expect(screen.getByText('Sem permissão para gravar.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cadastrar descarte' }));
    expect(actions.onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText('Escolha a máquina para descartar')).toBeInTheDocument();
    expect(screen.getByText('Diga por que o item saiu de uso')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Depósito' }));
    await user.click(screen.getByRole('combobox', { name: 'Peça do depósito' }));
    await user.click(await screen.findByText('Monitor 24P 75hz (3 na prateleira)'));
    const qty = screen.getByLabelText('Quantidade');
    await user.clear(qty);
    await user.type(qty, '5');
    await user.type(screen.getByLabelText('Motivo'), 'Quebrado');
    await user.click(screen.getByRole('button', { name: 'Cadastrar descarte' }));

    expect(actions.onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText('Só há 3 disponível no depósito')).toBeInTheDocument();
  });
});
