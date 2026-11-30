<!--
  @component
  A linha da `AzuosTable`: divisória mais leve que a borda de fora e nenhuma depois da última. O
  hover é o véu do card (`--hover-veil`): linha e card respondem ao mouse no mesmo tom.

  O véu é o MESMO nos três estados que acendem a linha — mouse em cima, menu da linha aberto e linha
  escolhida —, porque a coluna de ações presa à direita (`table-sticky-end`, em `tokens.css`) acende
  nesses mesmos estados com esse mesmo véu. Com o cinza do shadcn num deles, a célula presa ficaria
  de outra cor que o resto da linha.

  A LINHA QUE ABRE O REGISTRO (`onOpen`): a linha inteira é o alvo — o clique em qualquer célula
  abre, e não só no título. No teclado, a linha entra no Tab e abre com Enter ou Espaço, com o anel
  de foco. O que tem ação própria dentro dela (botão, link, campo, o menu da coluna de ações) segue
  fazendo só a sua ação, sem abrir junto.

  Recebe as mesmas props do `TableRow` do `ui/table`, mais `onOpen`.
-->
<script lang="ts" module>
  /** O que, clicado dentro da linha, faz a própria ação — e não abre o registro junto. */
  const OWN_ACTION_SELECTOR =
    'button, a, input, textarea, select, label, [role="button"], [role="menuitem"], [role="checkbox"], [contenteditable="true"]';

  /** Se o clique (ou a tecla) nesta linha abre o registro: não quando veio de algo com ação própria. */
  export function opensRow(row: Element, target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return true;
    const own = target.closest(OWN_ACTION_SELECTOR);

    return !own || !row.contains(own) || own === row;
  }
</script>

<script lang="ts">
  import type { ComponentProps } from 'svelte';

  import { TableRow } from '$lib/components/ui/table';
  import { cn } from '$lib/utils/cn';

  let {
    ref = $bindable(null),
    class: className,
    onOpen,
    onclick,
    onkeydown,
    ...restProps
  }: ComponentProps<typeof TableRow> & {
    /** A linha inteira abre o registro: no clique em qualquer célula, e no Enter ou Espaço. */
    onOpen?: () => void;
  } = $props();

  function handleClick(event: MouseEvent & { currentTarget: EventTarget & HTMLTableRowElement }) {
    onclick?.(event);
    if (!onOpen || event.defaultPrevented) return;
    if (!opensRow(event.currentTarget, event.target)) return;
    onOpen();
  }

  function handleKeydown(event: KeyboardEvent & { currentTarget: EventTarget & HTMLTableRowElement }) {
    onkeydown?.(event);
    if (!onOpen || event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onOpen();
  }
</script>

<TableRow
  bind:ref
  data-opens={onOpen ? 'true' : undefined}
  tabindex={onOpen ? 0 : undefined}
  class={cn(
    'border-border/60 hover:bg-hover-veil has-aria-expanded:bg-hover-veil data-[state=selected]:bg-hover-veil last:border-b-0',
    onOpen &&
      'focus-visible:bg-hover-veil focus-visible:ring-ring/50 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset',
    className,
  )}
  onclick={handleClick}
  onkeydown={handleKeydown}
  {...restProps}
/>
