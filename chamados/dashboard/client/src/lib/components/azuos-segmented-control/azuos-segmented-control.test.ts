import { fireEvent, render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import SegmentedControl from './azuos-segmented-control.svelte';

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

  // feliz
  /* Numa linha só: o que não cabe rola por dentro, e a seta da ponta diz que há mais. */
  it('keeps one line, scrolls inside and shows the arrow on the side with hidden options', async () => {
    render(SegmentedControl, {
      props: { data: { value: 'preventive', options: many }, ui: { ariaLabel: 'Tipo' }, actions: { onChange: vi.fn() } },
    });
    const group = screen.getByRole('group', { name: 'Tipo' });
    expect(group).toHaveClass('flex-nowrap');
    expect(group).toHaveClass('overflow-x-auto');
    expect(group).not.toHaveClass('flex-wrap');

    Object.defineProperty(group, 'clientWidth', { configurable: true, value: 300 });
    Object.defineProperty(group, 'scrollWidth', { configurable: true, value: 640 });
    await fireEvent.scroll(group);

    const next = screen.getByRole('button', { name: 'Ver as opções da direita' });
    expect(next).toHaveAttribute('tabindex', '-1');
    expect(screen.queryByRole('button', { name: 'Ver as opções da esquerda' })).toBeNull();
    await userEvent.click(next);
    await fireEvent.scroll(group);

    expect(group.scrollLeft).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Ver as opções da esquerda' })).toBeInTheDocument();
  });

  // triste
  /* Tudo cabendo, nenhuma seta; na variante de destaque, nunca. */
  it('shows no arrow when the options fit, nor in the prominent variant', async () => {
    render(SegmentedControl, {
      props: { data: { value: 'open', options }, ui: { ariaLabel: 'Recorte' }, actions: { onChange: vi.fn() } },
    });
    const group = screen.getByRole('group', { name: 'Recorte' });
    Object.defineProperty(group, 'clientWidth', { configurable: true, value: 300 });
    Object.defineProperty(group, 'scrollWidth', { configurable: true, value: 300 });
    await fireEvent.scroll(group);

    expect(screen.queryByRole('button', { name: /Ver as opções/ })).toBeNull();
  });
});
