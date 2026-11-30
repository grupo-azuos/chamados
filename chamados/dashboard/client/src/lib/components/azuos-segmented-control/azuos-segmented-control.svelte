<!--
  @component
  Um grupo de botões em que só um fica ligado — para trocar o RECORTE de uma tela ("Abertos",
  "Resolvidos").

  Botões lado a lado, e não um select: o recorte é a primeira pergunta da tela, e as opções precisam
  estar à vista para a pessoa saber que existem.

  O desenho é o do padrão Apple: um trilho em pílula cinza do tamanho das opções, e a opção ligada
  em branco por cima, com sombra. O destaque não é pintado em cada botão: ele DESLIZA até a opção
  escolhida. A variante `prominent` tira o trilho e pinta a ligada no azul principal.

  `aria-pressed` diz ao leitor de tela qual está ligado. O trilho fica SEMPRE NUMA LINHA SÓ:
  quebrar em duas linhas parecia outro controle. Quando as opções não cabem (muitas opções,
  diálogo estreito, celular), o trilho rola POR DENTRO, sem a barra nativa, e uma seta discreta
  aparece na ponta do lado em que há opção escondida (`AzuosOverflowArrows`). O trilho nunca passa
  da largura de quem o contém: nada é cortado na lateral do diálogo.

  - `data`: o valor ligado e as opções.
  - `ui`: o `ariaLabel`, a variante e classes extras.
  - `state`: `isDisabled`.
  - `actions`: `onChange`, só quando a opção muda.
-->
<script lang="ts" module>
  export type AzuosSegmentedControlOption = { value: string; label: string };

  export type AzuosSegmentedControlProps = {
    data: { value: string; options: AzuosSegmentedControlOption[] };
    ui: { ariaLabel: string; className?: string; variant?: 'default' | 'prominent' };
    state?: { isDisabled?: boolean };
    actions: { onChange: (value: string) => void };
  };
</script>

<script lang="ts">
  import OverflowArrows from '$lib/components/azuos-overflow-arrows/azuos-overflow-arrows.svelte';
  import { HorizontalOverflow } from '$lib/hooks/use-horizontal-overflow/use-horizontal-overflow.svelte';
  import { slidingIndicator } from '$lib/motion/sliding-indicator';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: controlState, actions }: AzuosSegmentedControlProps = $props();

  const isProminent = $derived(ui.variant === 'prominent');

  /* O que sobra de cada lado do trilho: é o que acende as setas das pontas. */
  const overflow = new HorizontalOverflow();

  function choose(value: string) {
    if (value === data.value) return;
    actions.onChange(value);
  }
</script>

<!-- O escolhido não pinta o próprio fundo: um destaque só DESLIZA até ele, como no menu. -->
<div class={cn('relative inline-flex max-w-full min-w-0', isProminent && 'w-full sm:w-auto')}>
<div
  {@attach overflow.attach}
  role="group"
  aria-label={ui.ariaLabel}
  use:slidingIndicator={{
    selector: '[aria-pressed="true"]',
    indicatorClass: isProminent ? 'rounded-full bg-primary' : 'rounded-full bg-segment-selected shadow-xs',
    attributes: ['aria-pressed'],
  }}
  class={cn(
    /* O trilho tem o tamanho das opções (padrão Apple), e não a largura da tela: uma pílula
       esticada com metade vazia parecia um campo. Quando não cabe, rola por dentro, numa linha,
       sem a barra nativa — quem avisa que há mais são as setas das pontas. */
    'bg-muted inline-flex w-fit max-w-full flex-nowrap gap-1 overflow-x-auto rounded-full p-1',
    '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
    isProminent && 'w-full gap-2 bg-transparent p-0 sm:w-auto',
    ui.className,
  )}
>
  {#each data.options as option (option.value)}
    {@const isActive = option.value === data.value}
    <button
      type="button"
      aria-pressed={isActive}
      disabled={controlState?.isDisabled}
      onclick={() => choose(option.value)}
      class={cn(
        'shrink-0 rounded-full px-3 py-1.5 text-sm whitespace-nowrap transition-[color,background-color,box-shadow] duration-200 disabled:cursor-not-allowed disabled:opacity-60',
        isActive
          ? 'text-foreground font-semibold'
          : 'text-muted-foreground hover:bg-hover-veil hover:text-foreground font-medium',
        isProminent &&
          'control-lg focus-visible:outline-primary flex-auto px-5 text-base whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 sm:flex-none',
        isProminent &&
          (isActive
            ? 'text-primary-foreground shadow-none'
            : 'bg-primary/10 text-ink-900 hover:bg-primary/20 hover:text-ink-900 shadow-none'),
      )}
    >
      {option.label}
    </button>
  {/each}
</div>
{#if !isProminent}
  <OverflowArrows
    state={{ canScrollStart: overflow.canScrollStart, canScrollEnd: overflow.canScrollEnd }}
    actions={{ onStep: overflow.step }}
  />
{/if}
</div>
