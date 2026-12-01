import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DisposalDialog, { type AzuosDisposalDialogDefaults } from './azuos-disposal-dialog.svelte';

function setup(
  over: {
    error?: string | null;
    editing?: DisposalEntry | null;
    defaults?: AzuosDisposalDialogDefaults;
  } = {},
) {
  const actions = {
    onConfirm: vi.fn(),
    onUpdateManual: vi.fn(),
    onCreateCategory: vi.fn(async (name: string) => name),
    onCancel: vi.fn(),
  };
  render(DisposalDialog, {
    props: {
      data: {
        computers: [{ value: '5', label: 'Computador 05', code: 'FIN-05', department: 'Financeiro' }],
        parts: [
          {
            value: '7',
            name: 'Monitor 24P 75hz',
            label: 'Monitor 24P 75hz (3 na prateleira)',
            categoryLabel: 'Monitor',
            conditionLabel: 'Nova',
            balance: 3,
          },
        ],
        tickets: [
          {
            value: '12',
            protocol: 'CH-0012',
            label: 'CH-0012 — Trocar monitor queimado',
            requesterName: 'Ana Exemplo',
            assignee: 'Carlos TI',
            department: 'Financeiro',
          },
        ],
        categories: [
          { value: 'other', label: 'Outro' },
          { value: 'Monitor 24P 75hz', label: 'Monitor 24P 75hz' },
        ],
        editing: over.editing ?? null,
        defaults: over.defaults,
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
  it('switches to deposit part origin, picks the part via search dialog and validates stock', async () => {
    const actions = setup();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Depósito' }));
    await user.click(screen.getByRole('button', { name: 'Peça do depósito' }));
    await user.click(await screen.findByRole('checkbox', { name: /Monitor 24P 75hz/ }));
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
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
    await user.click(screen.getByRole('button', { name: 'Peça do depósito' }));
    await user.click(await screen.findByRole('checkbox', { name: /Monitor 24P 75hz/ }));
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    const qty = screen.getByLabelText('Quantidade');
    await user.clear(qty);
    await user.type(qty, '5');
    await user.type(screen.getByLabelText('Motivo'), 'Quebrado');
    await user.click(screen.getByRole('button', { name: 'Cadastrar descarte' }));

    expect(actions.onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText('Só há 3 disponível no depósito')).toBeInTheDocument();
  });

  // feliz
  it('prefills defaults for direct deposit discard or ticket-linked disposal', async () => {
    const actions = setup({
      defaults: { origin: 'part', partId: 7, ticketId: 12, lockOrigin: true },
    });
    const user = userEvent.setup();

    expect(screen.queryByRole('button', { name: 'Item livre' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Motivo'), 'Descartado direto do depósito');
    await user.click(screen.getByRole('button', { name: 'Cadastrar descarte' }));

    expect(actions.onConfirm).toHaveBeenCalledWith({
      origin: 'part',
      partId: 7,
      quantity: 1,
      type: 'defect',
      reason: 'Descartado direto do depósito',
      computerId: null,
      ticketId: 12,
    });
  });

  // feliz
  it('edits an existing manual disposal entry and submits via onUpdateManual', async () => {
    const editing: DisposalEntry = {
      key: 'manual:31',
      origin: 'manual',
      recordId: 31,
      name: 'Fonte ATX 500W',
      code: null,
      category: 'other',
      quantity: 1,
      type: 'scrap',
      reason: 'Curto antigo',
      department: null,
      responsibleId: null,
      responsibleName: null,
      computerKind: null,
      computerId: 5,
      computerLabel: 'Computador 05',
      partId: 7,
      partName: 'Monitor 24P 75hz',
      ticketId: 12,
      ticketProtocol: 'CH-0012',
      canRevert: true,
      disposedAt: '2026-10-15T10:00:00.000Z',
      createdBy: 'ti@empresa.com.br',
    };
    const actions = setup({ editing });
    const user = userEvent.setup();

    expect(screen.getByText('Editar item descartado')).toBeInTheDocument();
    const nameField = screen.getByLabelText('Item descartado');
    await user.clear(nameField);
    await user.type(nameField, 'Fonte ATX 600W');
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(actions.onUpdateManual).toHaveBeenCalledWith(31, {
      name: 'Fonte ATX 600W',
      category: 'other',
      quantity: 1,
      type: 'scrap',
      reason: 'Curto antigo',
      computerId: 5,
      partId: 7,
      ticketId: 12,
    });
  });

  // feliz
  it('registers a new category from the combobox and selects a ticket from the search dialog', async () => {
    const actions = setup();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Item livre' }));
    await user.type(screen.getByLabelText('Item descartado'), 'Monitor antigo');

    await user.click(screen.getByRole('combobox', { name: 'Categoria do item' }));
    await user.type(screen.getByPlaceholderText('Buscar ou cadastrar categoria…'), 'Monitor 75HZ FHD');
    await user.click(await screen.findByText(/Cadastrar “Monitor 75HZ FHD”/));
    expect(actions.onCreateCategory).toHaveBeenCalledWith('Monitor 75HZ FHD');

    await user.click(screen.getByRole('button', { name: 'Chamado vinculado' }));
    await user.click(await screen.findByRole('checkbox', { name: /CH-0012/ }));
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));

    await user.type(screen.getByLabelText('Motivo'), 'Sem imagem');
    await user.click(screen.getByRole('button', { name: 'Cadastrar descarte' }));

    expect(actions.onConfirm).toHaveBeenCalledWith({
      origin: 'manual',
      name: 'Monitor antigo',
      category: 'Monitor 75HZ FHD',
      quantity: 1,
      type: 'defect',
      reason: 'Sem imagem',
      computerId: null,
      partId: null,
      ticketId: 12,
    });
  });

  // triste
  it('keeps selected origin and typed fields when options refetch or state changes while open', async () => {
    const actions = {
      onConfirm: vi.fn(),
      onUpdateManual: vi.fn(),
      onCreateCategory: vi.fn(),
      onCancel: vi.fn(),
    };
    const user = userEvent.setup();
    const { rerender } = render(DisposalDialog, {
      props: {
        data: { computers: [], parts: [], tickets: [], categories: [] },
        state: { isOpen: true, isLoadingOptions: true, error: null },
        actions,
      },
    });

    await user.click(screen.getByRole('button', { name: 'Item livre' }));
    await user.type(screen.getByLabelText('Item descartado'), 'Fonte ATX 500W');
    await user.click(screen.getByRole('button', { name: 'Lixo' }));
    await user.type(screen.getByLabelText('Motivo'), 'Queimada em pico de energia');

    /* Simula o término das consultas e um refetch em foco de janela com novos objetos `data`/`state`. */
    await rerender({
      data: {
        computers: [{ value: '5', label: 'Computador 05', code: 'FIN-05', department: 'Financeiro' }],
        parts: [
          {
            value: '7',
            name: 'Monitor 24P 75hz',
            label: 'Monitor 24P 75hz (3 na prateleira)',
            categoryLabel: 'Monitor',
            conditionLabel: 'Nova',
            balance: 3,
          },
        ],
        tickets: [
          {
            value: '12',
            protocol: 'CH-0012',
            label: 'CH-0012 — Trocar monitor',
          },
        ],
        categories: [{ value: 'other', label: 'Outro' }],
      },
      state: { isOpen: true, isLoadingOptions: false, isCreatingCategory: false, error: 'Erro temporário' },
      actions,
    });

    expect(screen.getByLabelText('Item descartado')).toHaveValue('Fonte ATX 500W');
    expect(screen.getByLabelText('Motivo')).toHaveValue('Queimada em pico de energia');

    await user.click(screen.getByRole('button', { name: 'Cadastrar descarte' }));
    expect(actions.onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: 'manual',
        name: 'Fonte ATX 500W',
        type: 'scrap',
        reason: 'Queimada em pico de energia',
      }),
    );

    /* Fechar e abrir novamente limpa o rascunho para um novo cadastro. */
    await rerender({
      data: { computers: [], parts: [], tickets: [], categories: [] },
      state: { isOpen: false },
      actions,
    });
    await rerender({
      data: { computers: [], parts: [], tickets: [], categories: [] },
      state: { isOpen: true },
      actions,
    });
    expect(screen.queryByLabelText('Item descartado')).not.toBeInTheDocument();
  });
});
