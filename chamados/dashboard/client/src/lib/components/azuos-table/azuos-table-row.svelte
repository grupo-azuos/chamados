<!--
  @component
  A linha da `AzuosTable`: divisória mais leve que a borda de fora e nenhuma depois da última. O
  hover é o véu do card (`--hover-veil`): linha e card respondem ao mouse no mesmo tom.

  O véu é o MESMO nos três estados que acendem a linha — mouse em cima, menu da linha aberto e linha
  escolhida —, porque a coluna de ações presa à direita (`table-sticky-end`, em `tokens.css`) acende
  nesses mesmos estados com esse mesmo véu. Com o cinza do shadcn num deles, a célula presa ficaria
  de outra cor que o resto da linha.

  Recebe as mesmas props do `TableRow` do `ui/table`.
-->
<script lang="ts">
  import type { ComponentProps } from 'svelte';

  import { TableRow } from '$lib/components/ui/table';
  import { cn } from '$lib/utils/cn';

  let { ref = $bindable(null), class: className, ...restProps }: ComponentProps<typeof TableRow> =
    $props();
</script>

<TableRow
  bind:ref
  class={cn(
    'border-border/60 hover:bg-hover-veil has-aria-expanded:bg-hover-veil data-[state=selected]:bg-hover-veil last:border-b-0',
    className,
  )}
  {...restProps}
/>
