<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';

  import OverflowArrows from './azuos-overflow-arrows.svelte';

  const { Story } = defineMeta({
    title: 'Components/AzuosOverflowArrows',
    component: OverflowArrows,
    parameters: { layout: 'padded' },
  });
</script>

{#snippet track(canScrollStart: boolean, canScrollEnd: boolean)}
  <div class="relative inline-flex w-72">
    <div class="bg-muted flex w-full gap-1 overflow-hidden rounded-full p-1 text-sm">
      {#each ['Todos os contextos', 'Infraestrutura', 'Sistema', 'Manutenção'] as label (label)}
        <span class="text-muted-foreground shrink-0 rounded-full px-3 py-1">{label}</span>
      {/each}
    </div>
    <OverflowArrows state={{ canScrollStart, canScrollEnd }} actions={{ onStep: () => {} }} />
  </div>
{/snippet}

<!-- No começo da fileira: só a seta da direita. -->
<Story name="Default" asChild>{@render track(false, true)}</Story>

<!-- No meio: as duas setas. -->
<Story name="BothSides" asChild>{@render track(true, true)}</Story>

<!-- No fim: só a da esquerda. -->
<Story name="AtTheEnd" asChild>{@render track(true, false)}</Story>

<!-- Caso limite: tudo cabe — nenhuma seta. -->
<Story name="EverythingFits" asChild>{@render track(false, false)}</Story>
