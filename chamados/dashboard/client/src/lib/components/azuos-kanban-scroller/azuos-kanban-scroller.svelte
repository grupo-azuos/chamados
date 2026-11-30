<!--
  @component
  A FAIXA QUE ROLA AS COLUNAS DO QUADRO (kanban) — o quadro dos chamados e o das tarefas.

  A barra de rolagem nativa embaixo das colunas parecia que o quadro tinha sido cortado, e sobrava
  um vão abaixo dela. No lugar dela, a navegação de lado do padrão Apple:
  - uma SETA EM CADA BORDA, redonda, branca e com sombra (sem gradiente, sem vidro), que só aparece
    quando há mais colunas daquele lado, e anda UMA COLUNA por clique;
  - a rolagem ENCAIXA na coluna (`scroll-snap`): o trackpad e o toque param com a coluna inteira à
    vista, nunca cortada no meio;
  - ARRASTAR o fundo do quadro com o mouse rola de lado (o cartão continua arrastando o cartão);
  - o INDICADOR DE POSIÇÃO embaixo: uma pílula por coluna, mais longa e escura nas que estão à
    vista; o clique numa pílula leva àquela coluna. A barra nativa fica escondida.

  O quadro ocupa a altura que recebe (`h-full`) e as colunas esticam até o pé dela: cada coluna
  rola por dentro, e não há vão embaixo. As colunas são os filhos `data-slot="kanban-column"` (o
  `AzuosKanbanColumn` já se marca); outro filho (um botão entre colunas) rola junto, fora do
  indicador.

  Props: `data.columns` (o id e o nome de cada coluna, na ordem, para o indicador); `ui.ariaLabel`
  e `ui.className`; as colunas vêm em `children`, uma por filho direto.
-->
<script lang="ts" module>
  import type { Snippet } from 'svelte';

  export type AzuosKanbanScrollerProps = {
    data: { columns: { id: string; title: string }[] };
    ui?: { ariaLabel?: string; className?: string };
    children?: Snippet;
  };

  /** Quanto da coluna precisa estar à vista para contar como "à vista" no indicador. */
  const VISIBLE_SHARE = 0.5;

  /** Quais colunas estão à vista na faixa: mais da metade dentro da caixa. */
  export function visibleColumnsOf(
    viewport: Pick<DOMRect, 'left' | 'right'>,
    columns: readonly Pick<DOMRect, 'left' | 'right' | 'width'>[],
  ): boolean[] {
    return columns.map((column) => {
      if (column.width <= 0) return false;
      const shown = Math.min(column.right, viewport.right) - Math.max(column.left, viewport.left);

      return shown / column.width >= VISIBLE_SHARE;
    });
  }

  /** O que, apertado no fundo do quadro, NÃO começa a rolar de lado: o cartão e os controles. */
  const NO_PAN_SELECTOR =
    '[aria-roledescription="cartão arrastável"], button, a, input, textarea, select, [contenteditable="true"], [data-no-pan]';

  /** Se apertar aqui começa a rolar o quadro arrastando: só o mouse, só o botão principal, só o fundo. */
  export function startsPan(event: Pick<PointerEvent, 'pointerType' | 'button' | 'target'>): boolean {
    if (event.pointerType !== 'mouse' || event.button !== 0) return false;
    if (!(event.target instanceof Element)) return false;

    return !event.target.closest(NO_PAN_SELECTOR);
  }
</script>

<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';

  import { HorizontalOverflow } from '$lib/hooks/use-horizontal-overflow/use-horizontal-overflow.svelte';
  import { prefersReducedMotion } from '$lib/motion/motion';
  import { cn } from '$lib/utils/cn';

  let { data, ui, children }: AzuosKanbanScrollerProps = $props();

  const overflow = new HorizontalOverflow();
  let viewport: HTMLDivElement | undefined = $state();
  let visible = $state<boolean[]>([]);
  let isPanning = $state(false);
  let panStartX = 0;
  let panStartLeft = 0;

  const hasMore = $derived(overflow.canScrollStart || overflow.canScrollEnd);

  /* As colunas são os filhos marcados (`AzuosKanbanColumn`); o que mais morar na faixa (o
     "+ Nova situação") não entra no indicador. Sem marca nenhuma, todo filho conta. */
  function columnsOf(node: HTMLElement): HTMLElement[] {
    const children = [...node.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
    const marked = children.filter((child) => child.dataset.slot === 'kanban-column');

    return marked.length > 0 ? marked : children;
  }

  function measureVisible(): void {
    if (!viewport) return;
    const rects = columnsOf(viewport).map((column) => column.getBoundingClientRect());
    visible = visibleColumnsOf(viewport.getBoundingClientRect(), rects);
  }

  $effect(() => {
    void data.columns.length;
    const node = viewport;
    if (!node) return;
    measureVisible();
    node.addEventListener('scroll', measureVisible, { passive: true });
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measureVisible);
    resize?.observe(node);

    return () => {
      node.removeEventListener('scroll', measureVisible);
      resize?.disconnect();
    };
  });

  function goTo(index: number): void {
    const column = viewport ? columnsOf(viewport)[index] : undefined;
    if (!column || !viewport) return;
    const left = viewport.scrollLeft + column.getBoundingClientRect().left - viewport.getBoundingClientRect().left;
    if (typeof viewport.scrollTo !== 'function') {
      viewport.scrollLeft = left;
      return;
    }
    viewport.scrollTo({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function onPointerDown(event: PointerEvent): void {
    if (!viewport || !startsPan(event) || !hasMore) return;
    isPanning = true;
    panStartX = event.clientX;
    panStartLeft = viewport.scrollLeft;
    viewport.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: PointerEvent): void {
    if (!isPanning || !viewport) return;
    viewport.scrollLeft = panStartLeft - (event.clientX - panStartX);
  }

  function onPointerUp(event: PointerEvent): void {
    if (!isPanning) return;
    isPanning = false;
    viewport?.releasePointerCapture?.(event.pointerId);
  }
</script>

<div
  data-slot="kanban-scroller"
  aria-label={ui?.ariaLabel}
  role={ui?.ariaLabel ? 'region' : undefined}
  class={cn('relative flex h-full min-h-0 w-full flex-col gap-2', ui?.className)}
>
  <!-- A faixa: rola de lado, encaixa na coluna e esconde a barra nativa. Enquanto o mouse arrasta
       o fundo, o encaixe desliga (senão ele brigaria com a mão). -->
  <div
    bind:this={viewport}
    {@attach overflow.attach}
    data-slot="kanban-scroller-viewport"
    data-panning={isPanning ? 'true' : undefined}
    role="presentation"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    class={cn(
      'flex min-h-0 w-full flex-1 items-stretch justify-start gap-4 overflow-x-auto overflow-y-hidden overscroll-x-contain',
      'snap-x snap-proximity [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:snap-start',
      hasMore && 'cursor-grab',
      isPanning && 'cursor-grabbing snap-none select-none',
    )}
  >
    {@render children?.()}
  </div>

  {#if overflow.canScrollStart}
    <button
      type="button"
      data-slot="kanban-scroller-previous"
      aria-label="Ver as colunas da esquerda"
      onclick={() => overflow.step(-1)}
      class="bg-popover text-foreground ring-foreground/8 control-icon-lg focus-visible:ring-ring absolute top-1/2 left-2 z-20 inline-flex -translate-y-1/2 items-center justify-center rounded-button shadow-xl ring-1 focus-visible:ring-2 focus-visible:outline-none motion-safe:animate-in motion-safe:fade-in-0"
    >
      <ChevronLeft aria-hidden="true" class="size-5" />
    </button>
  {/if}
  {#if overflow.canScrollEnd}
    <button
      type="button"
      data-slot="kanban-scroller-next"
      aria-label="Ver as colunas da direita"
      onclick={() => overflow.step(1)}
      class="bg-popover text-foreground ring-foreground/8 control-icon-lg focus-visible:ring-ring absolute top-1/2 right-2 z-20 inline-flex -translate-y-1/2 items-center justify-center rounded-button shadow-xl ring-1 focus-visible:ring-2 focus-visible:outline-none motion-safe:animate-in motion-safe:fade-in-0"
    >
      <ChevronRight aria-hidden="true" class="size-5" />
    </button>
  {/if}

  <!-- O indicador de posição: só quando há coluna escondida. As pílulas das colunas à vista são
       mais longas e escuras; o clique leva à coluna. -->
  {#if hasMore}
    <div
      data-slot="kanban-scroller-position"
      role="group"
      aria-label="Colunas do quadro"
      class="flex shrink-0 items-center justify-center gap-1.5"
    >
      {#each data.columns as column, index (column.id)}
        {@const isShown = visible[index] ?? false}
        <button
          type="button"
          aria-label={`Ir para a coluna ${column.title}`}
          aria-current={isShown ? 'true' : undefined}
          onclick={() => goTo(index)}
          class="group/dot inline-flex h-4 cursor-pointer items-center px-0.5"
        >
          <span
            aria-hidden="true"
            class={cn(
              'block h-1.5 rounded-full transition-[width,background-color] duration-200',
              isShown ? 'bg-foreground/45 w-5' : 'bg-foreground/15 group-hover/dot:bg-foreground/30 w-1.5',
            )}
          ></span>
        </button>
      {/each}
    </div>
  {/if}
</div>
