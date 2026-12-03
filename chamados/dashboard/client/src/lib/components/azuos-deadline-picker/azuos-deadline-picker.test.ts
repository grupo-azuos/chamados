import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import AzuosDeadlinePicker from './azuos-deadline-picker.svelte';

describe('AzuosDeadlinePicker', () => {
  // feliz
  it('picks a quick preset from the popover trigger and closes the popover', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(AzuosDeadlinePicker, {
      props: {
        data: { value: null, today: '2026-12-02', ariaLabel: 'Definir prazo' },
        actions: { onChange },
      },
    });

    const trigger = screen.getByRole('button', { name: 'Definir prazo' });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Em 3 dias' }));

    expect(onChange).toHaveBeenCalledWith('2026-12-05');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  // feliz
  it('clears the deadline when Sem prazo is clicked in field variant', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(AzuosDeadlinePicker, {
      props: {
        data: { value: '2026-12-05', today: '2026-12-02', ariaLabel: 'Prazo' },
        ui: { variant: 'field' },
        actions: { onChange },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Sem prazo' }));

    expect(onChange).toHaveBeenCalledWith(null);
  });

  // triste
  it('disables presets earlier than min and shows validation error', () => {
    render(AzuosDeadlinePicker, {
      props: {
        data: {
          value: null,
          min: '2026-12-05',
          today: '2026-12-02',
          ariaLabel: 'Prazo',
        },
        ui: { variant: 'field' },
        state: { error: 'O prazo não pode ser antes do início' },
        actions: { onChange: vi.fn() },
      },
    });

    expect(screen.getByRole('button', { name: 'Hoje' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Amanhã' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Em 3 dias' })).toBeEnabled();
    expect(screen.getByRole('alert')).toHaveTextContent('O prazo não pode ser antes do início');
  });

  // triste
  it('locks the control while saving or disabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(AzuosDeadlinePicker, {
      props: {
        data: {
          value: '2026-12-05',
          today: '2026-12-02',
          label: 'Vence 05/12/2026',
          ariaLabel: 'Alterar prazo',
        },
        state: { isSaving: true },
        actions: { onChange },
      },
    });

    const trigger = screen.getByRole('button', { name: 'Alterar prazo' });
    expect(trigger).toBeDisabled();
    await user.click(trigger);
    expect(onChange).not.toHaveBeenCalled();
  });
});
