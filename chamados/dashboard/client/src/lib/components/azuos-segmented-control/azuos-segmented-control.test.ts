import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import SegmentedControl, { wrapsOf } from './azuos-segmented-control.svelte';

const options = [
  { value: 'open', label: 'Abertos' },
  { value: 'done', label: 'Resolvidos' },
];

describe('AzuosSegmentedControl', () => {
  // feliz
  it('tells which option is on and switches to another one', async () => {
    const onChange = vi.fn();
    render(SegmentedControl, {
      props: {
        data: { value: 'open', options },
        ui: { ariaLabel: 'Recorte' },
        actions: { onChange },
      },
    });

    expect(screen.getByRole('button', { name: 'Abertos' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Resolvidos' }));

    expect(onChange).toHaveBeenCalledWith('done');
  });

  // triste
  it('does not call onChange again for the option already on', async () => {
    const onChange = vi.fn();
    render(SegmentedControl, {
      props: {
        data: { value: 'open', options },
        ui: { ariaLabel: 'Recorte' },
        actions: { onChange },
      },
    });

    await userEvent.click(screen.getByRole('button', { name: 'Abertos' }));

    expect(onChange).not.toHaveBeenCalled();
  });

  it('locks every option when disabled', () => {
    render(SegmentedControl, {
      props: {
        data: { value: 'open', options },
        ui: { ariaLabel: 'Recorte' },
        state: { isDisabled: true },
        actions: { onChange: vi.fn() },
      },
    });

    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
  });
});

describe('AzuosSegmentedControl — the prominent variant', () => {
  // feliz
  it('draws bigger options without the tray, marking the active one', () => {
    render(SegmentedControl, {
      props: { data: { value: 'open', options }, ui: { ariaLabel: 'Situação', variant: 'prominent' }, actions: { onChange: vi.fn() } },
    });
    const group = screen.getByRole('group', { name: 'Situação' });
    expect(group).toHaveClass('bg-transparent');
    expect(screen.getByRole('button', { name: 'Abertos' })).toHaveClass('control-lg');
  });
});

describe('AzuosSegmentedControl — muitas opções', () => {
  const many = [
    { value: 'preventive', label: 'Preventiva' },
    { value: 'corrective', label: 'Corretiva' },
    { value: 'part_replacement', label: 'Troca de peça' },
    { value: 'reinstall', label: 'Reinstalação' },
    { value: 'cleaning', label: 'Limpeza' },
    { value: 'other', label: 'Outro' },
  ];

  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'offsetTop');
  });

  // feliz
  /* As opções que não cabem quebram linha dentro do trilho, que troca a pílula pelo canto do card. */
  it('wraps the options that do not fit, with the card corner instead of the pill', () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        return this.textContent?.trim() === 'Outro' ? 40 : 0;
      },
    });
    render(SegmentedControl, {
      props: { data: { value: 'other', options: many }, ui: { ariaLabel: 'Tipo' }, actions: { onChange: vi.fn() } },
    });

    const group = screen.getByRole('group', { name: 'Tipo' });
    expect(group).toHaveClass('flex-wrap');
    expect(group).not.toHaveClass('overflow-x-auto');
    expect(group).toHaveAttribute('data-wrapped', 'true');
    expect(group).toHaveClass('rounded-surface');
  });

  // triste
  /* Numa linha só, continua a pílula; sem opção nenhuma, não há o que medir. */
  it('keeps the pill on a single line and measures nothing without options', () => {
    render(SegmentedControl, {
      props: { data: { value: 'open', options }, ui: { ariaLabel: 'Recorte' }, actions: { onChange: vi.fn() } },
    });

    const group = screen.getByRole('group', { name: 'Recorte' });
    expect(group).toHaveClass('rounded-full');
    expect(group).not.toHaveAttribute('data-wrapped');
    expect(wrapsOf(document.createElement('div'))).toBe(false);
  });
});
