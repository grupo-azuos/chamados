import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import OverflowArrows from './azuos-overflow-arrows.svelte';

describe('AzuosOverflowArrows', () => {
  // feliz
  it('shows an arrow on each side with more, out of the Tab order, and walks that way', async () => {
    const onStep = vi.fn();
    render(OverflowArrows, {
      props: { state: { canScrollStart: true, canScrollEnd: true }, actions: { onStep } },
    });

    const previous = screen.getByRole('button', { name: 'Ver as opções da esquerda' });
    expect(previous).toHaveAttribute('tabindex', '-1');
    await userEvent.click(previous);
    await userEvent.click(screen.getByRole('button', { name: 'Ver as opções da direita' }));

    expect(onStep.mock.calls).toEqual([[-1], [1]]);
  });

  // triste
  it('draws no arrow when nothing is hidden', () => {
    render(OverflowArrows, {
      props: { state: { canScrollStart: false, canScrollEnd: false }, actions: { onStep: vi.fn() } },
    });

    expect(screen.queryByRole('button')).toBeNull();
  });
});
