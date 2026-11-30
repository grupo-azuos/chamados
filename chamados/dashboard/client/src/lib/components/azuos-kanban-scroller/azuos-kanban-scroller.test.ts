import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import Harness from './azuos-kanban-scroller-harness.test.svelte';
import { startsPan, visibleColumnsOf } from './azuos-kanban-scroller.svelte';

/** O jsdom não tem layout: a caixa ganha medidas de mentira para a faixa ter o que rolar. */
function fakeOverflow(viewport: HTMLElement, scrollWidth: number) {
  Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 600 });
  Object.defineProperty(viewport, 'scrollWidth', { configurable: true, value: scrollWidth });
}

function viewportOf(container: HTMLElement): HTMLElement {
  return container.querySelector('[data-slot="kanban-scroller-viewport"]')!;
}

describe('the board strip helpers', () => {
  // feliz
  it('counts a column as shown when more than half of it is inside the strip', () => {
    const viewport = { left: 0, right: 600 };
    const columns = [
      { left: 0, right: 320, width: 320 },
      { left: 336, right: 656, width: 320 },
      { left: 672, right: 992, width: 320 },
    ];

    expect(visibleColumnsOf(viewport, columns)).toEqual([true, true, false]);
  });

  // triste
  it('counts no column of zero width, and never pans from a card, a button or another mouse button', () => {
    expect(visibleColumnsOf({ left: 0, right: 600 }, [{ left: 0, right: 0, width: 0 }])).toEqual([false]);

    const card = document.createElement('div');
    card.setAttribute('aria-roledescription', 'cartão arrastável');
    const inner = document.createElement('span');
    card.append(inner);
    const floor = document.createElement('div');

    expect(startsPan({ pointerType: 'mouse', button: 0, target: inner })).toBe(false);
    expect(startsPan({ pointerType: 'mouse', button: 0, target: document.createElement('button') })).toBe(false);
    expect(startsPan({ pointerType: 'touch', button: 0, target: floor })).toBe(false);
    expect(startsPan({ pointerType: 'mouse', button: 2, target: floor })).toBe(false);
    expect(startsPan({ pointerType: 'mouse', button: 0, target: floor })).toBe(true);
  });
});

describe('AzuosKanbanScroller', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // feliz
  /* Com mais colunas à direita: a seta da direita e o indicador aparecem; a da esquerda, não. A
     seta anda uma coluna, e aí a da esquerda aparece. */
  it('shows the arrow only on the side with more columns, and walks one column per click', async () => {
    const { container } = render(Harness);
    const viewport = viewportOf(container);
    fakeOverflow(viewport, 1800);
    await fireEvent.scroll(viewport);

    expect(screen.getByRole('button', { name: 'Ver as colunas da direita' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver as colunas da esquerda' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Colunas do quadro' })).toBeInTheDocument();
    /* O indicador tem uma pílula por COLUNA: o botão entre colunas não conta. */
    expect(screen.getAllByRole('button', { name: /Ir para a coluna/ })).toHaveLength(3);

    await userEvent.click(screen.getByRole('button', { name: 'Ver as colunas da direita' }));
    await fireEvent.scroll(viewport);

    expect(viewport.scrollLeft).toBeGreaterThan(0);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Ver as colunas da esquerda' })).toBeInTheDocument(),
    );
  });

  // feliz
  it('pans the strip when the mouse drags its floor', async () => {
    const { container } = render(Harness);
    const viewport = viewportOf(container);
    fakeOverflow(viewport, 1800);
    await fireEvent.scroll(viewport);
    viewport.scrollLeft = 300;

    await fireEvent.pointerDown(viewport, { pointerType: 'mouse', button: 0, clientX: 400, pointerId: 1 });
    expect(viewport).toHaveAttribute('data-panning', 'true');
    await fireEvent.pointerMove(viewport, { pointerType: 'mouse', clientX: 300, pointerId: 1 });
    expect(viewport.scrollLeft).toBe(400);
    await fireEvent.pointerUp(viewport, { pointerType: 'mouse', pointerId: 1 });
    expect(viewport).not.toHaveAttribute('data-panning');
  });

  // triste
  /* Tudo cabendo, não há seta, nem indicador, nem arrastar o fundo: a barra nativa nunca aparece. */
  it('shows no arrow, no position and does not pan when every column fits', async () => {
    const { container } = render(Harness);
    const viewport = viewportOf(container);
    fakeOverflow(viewport, 600);
    await fireEvent.scroll(viewport);

    expect(screen.queryByRole('button', { name: /Ver as colunas/ })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Colunas do quadro' })).toBeNull();
    expect(viewport.className).toContain('[scrollbar-width:none]');
    await fireEvent.pointerDown(viewport, { pointerType: 'mouse', button: 0, clientX: 400, pointerId: 1 });
    expect(viewport).not.toHaveAttribute('data-panning');
  });
});
