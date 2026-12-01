import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';

import ViewModeToggle, {
  effectiveActiveMode,
  resolveModeItem,
  type AzuosViewMode,
} from './azuos-view-mode-toggle.svelte';

describe('AzuosViewModeToggle', () => {
  it('renders all canonical mode buttons with accessible labels', () => {
    const modes: AzuosViewMode[] = ['table', 'cards', 'board', 'calendar', 'timeline', 'map'];
    render(ViewModeToggle, {
      props: {
        data: { modes, value: 'cards' },
        actions: { onChange: vi.fn() },
      },
    });

    expect(screen.getByRole('button', { name: 'Ver em tabela' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver em cards' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver em quadro' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver em calendário' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver em linha do tempo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver em mapa' })).toBeInTheDocument();
  });

  it('marks the active mode button as pressed', () => {
    render(ViewModeToggle, {
      props: {
        data: { modes: ['table', 'cards', 'board'], value: 'board' },
        actions: { onChange: vi.fn() },
      },
    });

    expect(screen.getByRole('button', { name: 'Ver em quadro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Ver em cards' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Ver em tabela' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('calls onChange with the selected mode when clicked', async () => {
    const onChange = vi.fn();
    render(ViewModeToggle, {
      props: {
        data: { modes: ['table', 'cards', 'board', 'calendar'], value: 'cards' },
        actions: { onChange },
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Ver em calendário' }));
    expect(onChange).toHaveBeenCalledWith('calendar');
  });

  it('does not call onChange when clicking the currently active mode', async () => {
    const onChange = vi.fn();
    render(ViewModeToggle, {
      props: {
        data: { modes: ['table', 'cards', 'board'], value: 'cards' },
        actions: { onChange },
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Ver em cards' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('resolveModeItem & effectiveActiveMode helpers', () => {
  it('resolves string mode to canonical item', () => {
    const item = resolveModeItem('timeline');
    expect(item.mode).toBe('timeline');
    expect(item.label).toBe('Ver em linha do tempo');
    expect(item.icon).toBeDefined();
  });

  it('resolves custom object overriding label', () => {
    const item = resolveModeItem({ mode: 'map', label: 'Ver mapa de sistemas' });
    expect(item.mode).toBe('map');
    expect(item.label).toBe('Ver mapa de sistemas');
  });

  it('falls back to cards on narrow screens when table is selected', () => {
    expect(effectiveActiveMode('table', true, ['table', 'cards', 'board'])).toBe('cards');
    expect(effectiveActiveMode('table', false, ['table', 'cards', 'board'])).toBe('table');
    expect(effectiveActiveMode('board', true, ['table', 'cards', 'board'])).toBe('board');
  });
});
