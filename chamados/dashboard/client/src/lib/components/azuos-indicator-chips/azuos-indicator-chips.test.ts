import UserX from '@lucide/svelte/icons/user-x';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';

import IndicatorChips, { type AzuosIndicatorChip } from './azuos-indicator-chips.svelte';

const ITEMS: AzuosIndicatorChip[] = [
  { key: 'unassigned', label: 'Sem responsável', count: 1234, tone: 'warning', icon: UserX },
  { key: 'urgent', label: 'Urgentes', count: 3, tone: 'danger' },
];

describe('AzuosIndicatorChips', () => {
  // feliz
  it('draws each chip with its count and filters on click', async () => {
    const onToggle = vi.fn();
    render(IndicatorChips, {
      props: { data: { items: ITEMS, selectedKeys: [] }, actions: { onToggle } },
    });

    expect(screen.getByText('Outros indicadores')).toBeInTheDocument();
    const chip = screen.getByRole('button', { name: 'Sem responsável 1.234: filtrar a lista' });
    expect(chip).toHaveAttribute('aria-pressed', 'false');

    await fireEvent.click(chip);
    expect(onToggle).toHaveBeenCalledWith('unassigned');
  });

  // feliz
  it('marks the selected chip and says the next click removes the filter', () => {
    render(IndicatorChips, {
      props: {
        data: { items: ITEMS, selectedKeys: ['urgent'], label: 'Mais recortes' },
        actions: { onToggle: vi.fn() },
      },
    });

    expect(screen.getByText('Mais recortes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Urgentes 3: tirar o filtro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  // triste
  it('shows the chips without numbers and without clicks while loading', async () => {
    const onToggle = vi.fn();
    render(IndicatorChips, {
      props: {
        data: { items: ITEMS, selectedKeys: [] },
        state: { isLoading: true },
        actions: { onToggle },
      },
    });

    const chip = screen.getByRole('button', { name: 'Urgentes …: filtrar a lista' });
    expect(chip).toBeDisabled();
    await fireEvent.click(chip);
    expect(onToggle).not.toHaveBeenCalled();
  });

  // triste
  it('draws nothing without indicators', () => {
    const { container } = render(IndicatorChips, {
      props: { data: { items: [], selectedKeys: [] }, actions: { onToggle: vi.fn() } },
    });

    expect(container.querySelector('[data-slot="indicator-chips"]')).toBeNull();
  });
});
