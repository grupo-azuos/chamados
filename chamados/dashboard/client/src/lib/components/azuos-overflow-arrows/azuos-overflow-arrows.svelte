<!--
  @component
  AS SETAS DISCRETAS DE UMA FILEIRA QUE ROLA POR DENTRO — o controle segmentado e as pastilhas do
  seletor de opções. A fileira fica numa linha só (quebrar em duas linhas, com as bolinhas soltas,
  parecia outro controle); quando não cabe, ela rola de lado, e estas setas dizem que há mais:
  cada uma só aparece do lado em que há opção escondida, e anda um passo por clique.

  As setas moram nas pontas do trilho, no cinza dele (sem gradiente, sem vidro), e ficam fora da
  ordem do Tab: o teclado já anda pelas opções, e a opção em foco rola para a vista sozinha.

  Função pura de props: `state` diz de que lado há mais (`canScrollStart`, `canScrollEnd`, do
  `HorizontalOverflow`); `actions.onStep` anda para a esquerda (-1) ou para a direita (1).
  Mora dentro de uma caixa `relative` em volta do trilho.
-->
<script lang="ts" module>
  export type AzuosOverflowArrowsProps = {
    state: { canScrollStart: boolean; canScrollEnd: boolean };
    ui?: { startLabel?: string; endLabel?: string };
    actions: { onStep: (direction: -1 | 1) => void };
  };
</script>

<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';

  import { cn } from '$lib/utils/cn';

  let { state: arrowState, ui, actions }: AzuosOverflowArrowsProps = $props();

  const ARROW =
    'bg-muted text-muted-foreground hover:text-foreground absolute inset-y-1 z-10 inline-flex aspect-square cursor-pointer items-center justify-center rounded-full motion-safe:animate-in motion-safe:fade-in-0';
</script>

{#if arrowState.canScrollStart}
  <button
    type="button"
    tabindex={-1}
    data-slot="overflow-arrow-start"
    aria-label={ui?.startLabel ?? 'Ver as opções da esquerda'}
    onclick={() => actions.onStep(-1)}
    class={cn(ARROW, 'left-1')}
  >
    <ChevronLeft aria-hidden="true" class="size-3.5" />
  </button>
{/if}
{#if arrowState.canScrollEnd}
  <button
    type="button"
    tabindex={-1}
    data-slot="overflow-arrow-end"
    aria-label={ui?.endLabel ?? 'Ver as opções da direita'}
    onclick={() => actions.onStep(1)}
    class={cn(ARROW, 'right-1')}
  >
    <ChevronRight aria-hidden="true" class="size-3.5" />
  </button>
{/if}
