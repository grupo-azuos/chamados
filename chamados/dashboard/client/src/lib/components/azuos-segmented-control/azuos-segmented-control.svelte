<!--
  @component
  Um grupo de botões em que só um fica ligado — para trocar o RECORTE de uma tela ("Abertos",
  "Resolvidos").

  Botões lado a lado, e não um select: o recorte é a primeira pergunta da tela, e as opções precisam
  estar à vista para a pessoa saber que existem.

  O desenho é o do padrão Apple: um trilho em pílula cinza do tamanho das opções, e a opção ligada
  em branco por cima, com sombra. O destaque não é pintado em cada botão: ele DESLIZA até a opção
  escolhida. A variante `prominent` tira o trilho e pinta a ligada no azul principal.

  `aria-pressed` diz ao leitor de tela qual está ligado. Quando as opções não cabem (muitas
  opções, diálogo estreito, celular), elas QUEBRAM LINHA dentro do trilho — nada fica escondido
  nem cortado na lateral. Em mais de uma linha, o trilho troca a pílula pelo canto do card
  (`rounded-surface`, concêntrico com as pílulas de dentro): uma pílula alta viraria um ovo, e o
  canto cortaria a primeira opção.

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

  /** As opções quebraram linha: a última não está na mesma altura da primeira. */
  export function wrapsOf(node: HTMLElement): boolean {
    const buttons = node.querySelectorAll<HTMLElement>('button');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (!first || !last) return false;

    return last.offsetTop > first.offsetTop;
  }
</script>

<script lang="ts">
  import { slidingIndicator } from '$lib/motion/sliding-indicator';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: controlState, actions }: AzuosSegmentedControlProps = $props();

  const isProminent = $derived(ui.variant === 'prominent');

  let group: HTMLDivElement | undefined = $state();
  let isWrapped = $state(false);

  /* Mede de novo quando o trilho muda de largura (o diálogo abre, a janela estreita) e quando as
     opções mudam. */
  $effect(() => {
    void data.options.length;
    if (!group) return;
    const node = group;
    const measure = () => {
      isWrapped = wrapsOf(node);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);

    return () => observer.disconnect();
  });

  function choose(value: string) {
    if (value === data.value) return;
    actions.onChange(value);
  }
</script>

<!-- O escolhido não pinta o próprio fundo: um destaque só DESLIZA até ele, como no menu. -->
<div
  bind:this={group}
  role="group"
  aria-label={ui.ariaLabel}
  data-wrapped={isWrapped ? 'true' : undefined}
  use:slidingIndicator={{
    selector: '[aria-pressed="true"]',
    indicatorClass: isProminent ? 'rounded-full bg-primary' : 'rounded-full bg-segment-selected shadow-xs',
    attributes: ['aria-pressed'],
  }}
  class={cn(
    /* O trilho tem o tamanho das opções (padrão Apple), e não a largura da tela: uma pílula
       esticada com metade vazia parecia um campo. Quando não cabe, as opções quebram linha. */
    'bg-muted inline-flex w-fit max-w-full flex-wrap gap-1 p-1',
    isWrapped ? 'rounded-surface' : 'rounded-full',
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
