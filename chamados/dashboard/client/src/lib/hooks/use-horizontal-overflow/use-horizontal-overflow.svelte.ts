import { prefersReducedMotion } from '$lib/motion/motion';

/**
 * O QUE SOBRA DE CADA LADO DE UMA FAIXA QUE ROLA DE LADO — o quadro kanban, a fileira de opções.
 *
 * A barra de rolagem nativa embaixo das colunas parecia que o quadro tinha sido cortado. No lugar
 * dela, quem usa este comportamento mostra uma seta em cada borda SÓ quando há mais conteúdo
 * daquele lado, e anda um passo (uma coluna, uma opção) por clique. A faixa continua rolando com o
 * trackpad, a roda com Shift e o toque, como sempre.
 *
 * Uso: `const overflow = new HorizontalOverflow();` e `{@attach overflow.attach}` na caixa que
 * rola; `overflow.canScrollStart`/`canScrollEnd` dizem se cada seta aparece, e
 * `overflow.step(-1 | 1)` anda um passo.
 */

/** Folga para arredondamento do navegador: meio pixel sobrando não é "tem mais". */
const EDGE_TOLERANCE_PX = 2;

/** O espaço entre os itens, usado no passo quando não dá para medir. */
const FALLBACK_GAP_PX = 16;

/** Se há conteúdo escondido à esquerda e à direita da caixa. */
export function overflowOf(box: {
  scrollLeft: number;
  clientWidth: number;
  scrollWidth: number;
}): { start: boolean; end: boolean } {
  const hidden = box.scrollWidth - box.clientWidth;
  if (hidden <= EDGE_TOLERANCE_PX) return { start: false, end: false };

  return {
    start: box.scrollLeft > EDGE_TOLERANCE_PX,
    end: box.scrollLeft < hidden - EDGE_TOLERANCE_PX,
  };
}

/**
 * Quanto anda um passo: a largura do primeiro item mais o espaço entre eles — uma coluna do
 * quadro, uma opção da fileira, por clique. Sem item, quase a caixa inteira.
 */
export function stepOf(node: HTMLElement): number {
  /* O destaque que desliza (`aria-hidden`) também mora na faixa: o passo é o de um item de verdade. */
  const first = [...node.children].find(
    (child): child is HTMLElement => child instanceof HTMLElement && child.getAttribute('aria-hidden') !== 'true',
  );
  if (!first || first.offsetWidth === 0) return Math.max(node.clientWidth * 0.8, 1);
  const gap = Number.parseFloat(getComputedStyle(node).columnGap);

  return first.offsetWidth + (Number.isFinite(gap) ? gap : FALLBACK_GAP_PX);
}

export class HorizontalOverflow {
  canScrollStart = $state(false);
  canScrollEnd = $state(false);
  node: HTMLElement | null = null;

  /** Lê a caixa de novo (rolou, mudou de tamanho, ganhou item). */
  update = (): void => {
    if (!this.node) return;
    const { start, end } = overflowOf(this.node);
    this.canScrollStart = start;
    this.canScrollEnd = end;
  };

  attach = (node: HTMLElement): (() => void) => {
    this.node = node;
    this.update();
    node.addEventListener('scroll', this.update, { passive: true });
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(this.update);
    resize?.observe(node);
    const children = typeof MutationObserver === 'undefined' ? undefined : new MutationObserver(this.update);
    children?.observe(node, { childList: true });

    return () => {
      node.removeEventListener('scroll', this.update);
      resize?.disconnect();
      children?.disconnect();
      this.node = null;
    };
  };

  /** Anda um passo para a esquerda (-1) ou para a direita (1). */
  step = (direction: -1 | 1): void => {
    const node = this.node;
    if (!node) return;
    const left = direction * stepOf(node);
    if (typeof node.scrollBy !== 'function') {
      node.scrollLeft += left;
      this.update();
      return;
    }
    node.scrollBy({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
}
