import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import ComputerDisposalDialog from './azuos-computer-disposal-dialog.svelte';

const data = {
  computerName: 'RECEPCAO-09',
  reasons: [{ value: 'Placa-mãe queimada', label: 'Placa-mãe queimada' }],
};

describe('AzuosComputerDisposalDialog', () => {
  // feliz
  it('hands over the dynamic motivo and optional observacao that were chosen', async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(ComputerDisposalDialog, {
      props: { data, state: { isOpen: true }, actions: { onConfirm, onCancel: vi.fn() } },
    });

    await user.click(screen.getByRole('combobox', { name: 'Motivo do descarte' }));
    await user.click(await screen.findByText('Placa-mãe queimada'));
    await user.type(screen.getByLabelText('Observação (opcional)'), 'Sem vídeo após surto');
    await user.click(screen.getByRole('button', { name: 'Descartar máquina' }));

    expect(onConfirm).toHaveBeenCalledWith({
      type: 'Placa-mãe queimada',
      reason: 'Sem vídeo após surto',
    });
  });

  it('creates a new motivo directly from the combobox and submits with empty observacao', async () => {
    const onConfirm = vi.fn();
    const onCreateReason = vi.fn(async (name: string) => name);
    const user = userEvent.setup();
    render(ComputerDisposalDialog, {
      props: {
        data: { computerName: 'RECEPCAO-09', reasons: [] },
        state: { isOpen: true },
        actions: { onConfirm, onCreateReason, onCancel: vi.fn() },
      },
    });

    await user.click(screen.getByRole('combobox', { name: 'Motivo do descarte' }));
    await user.type(screen.getByPlaceholderText('Buscar ou cadastrar motivo…'), 'Obsolescência');
    await user.click(await screen.findByText(/Cadastrar “Obsolescência”/));
    await user.click(screen.getByRole('button', { name: 'Descartar máquina' }));

    expect(onCreateReason).toHaveBeenCalledWith('Obsolescência');
    expect(onConfirm).toHaveBeenCalledWith({ type: 'Obsolescência', reason: null });
  });

  it('explains that nothing is deleted before it happens', () => {
    render(ComputerDisposalDialog, {
      props: {
        data,
        state: { isOpen: true },
        actions: { onConfirm: vi.fn(), onCancel: vi.fn() },
      },
    });

    expect(screen.getByText(/Nada é apagado/)).toBeInTheDocument();
  });

  // triste
  it('refuses to dispose without choosing or registering a motivo, without calling anyone', async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(ComputerDisposalDialog, {
      props: { data, state: { isOpen: true }, actions: { onConfirm, onCancel: vi.fn() } },
    });

    await user.click(screen.getByRole('button', { name: 'Descartar máquina' }));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha ou cadastre um motivo');
  });

  it('shows the reason the server refused, without closing', () => {
    render(ComputerDisposalDialog, {
      props: {
        data,
        state: { isOpen: true, error: 'Você não tem permissão para alterar o cadastro.' },
        actions: { onConfirm: vi.fn(), onCancel: vi.fn() },
      },
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Você não tem permissão para alterar o cadastro.',
    );
  });
});

describe('registering from the disposal list', () => {
  const computers = [{ value: '9', label: 'Máquina da recepção', code: 'RECEP-09' }];
  const reasons = [{ value: 'Placa sem conserto', label: 'Placa sem conserto' }];

  // feliz
  it('searches the machine and submits it with the motivo', async () => {
    const onConfirm = vi.fn();
    render(ComputerDisposalDialog, {
      data: { computers, reasons },
      state: { isOpen: true },
      actions: { onConfirm, onCancel: vi.fn() },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Máquina para descarte' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: /Máquina da recepção/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Motivo do descarte' }));
    await userEvent.click(await screen.findByText('Placa sem conserto'));
    await userEvent.click(screen.getByRole('button', { name: 'Descartar máquina' }));
    expect(onConfirm).toHaveBeenCalledWith({
      computerId: 9,
      type: 'Placa sem conserto',
      reason: null,
    });
  });

  // triste
  it('requires a machine instead of sending an incomplete disposal', async () => {
    const onConfirm = vi.fn();
    render(ComputerDisposalDialog, {
      data: { computers, reasons },
      state: { isOpen: true },
      actions: { onConfirm, onCancel: vi.fn() },
    });
    await userEvent.click(screen.getByRole('combobox', { name: 'Motivo do descarte' }));
    await userEvent.click(await screen.findByText('Placa sem conserto'));
    await userEvent.click(screen.getByRole('button', { name: 'Descartar máquina' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha a máquina para descartar');
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
