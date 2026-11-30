<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';

  import StageColumn from '$lib/components/azuos-kanban-column/azuos-kanban-column.svelte';

  import KanbanScroller from './azuos-kanban-scroller.svelte';

  const many = [
    { id: 'open', title: 'Abertos', tone: 'blue' },
    { id: 'reply', title: 'Retorno do solicitante', tone: 'plum' },
    { id: 'doing', title: 'Em atendimento', tone: 'yellow' },
    { id: 'waiting', title: 'Aguardando solicitante', tone: 'copper' },
    { id: 'third', title: 'Aguardando terceiros', tone: 'steel' },
    { id: 'done', title: 'Resolvidos', tone: 'green' },
    { id: 'caveats', title: 'Resolvidos com ressalva', tone: 'green' },
    { id: 'cancelled', title: 'Cancelados', tone: 'slate' },
  ] as const;

  const { Story } = defineMeta({
    title: 'Components/AzuosKanbanScroller',
    component: KanbanScroller,
    parameters: { layout: 'padded' },
  });
</script>

{#snippet columnsOf(list: readonly (typeof many)[number][], cards: number)}
  {#each list as column (column.id)}
    <StageColumn data={{ title: column.title, count: cards }} ui={{ tone: column.tone }}>
      {#each Array.from({ length: cards }, (_, index) => index) as index (index)}
        <div class="bg-card rounded-surface shadow-card p-4 text-sm">Cartão {index + 1}</div>
      {/each}
    </StageColumn>
  {/each}
{/snippet}

<!-- Caso limite: muitas colunas. A seta da direita aparece (a da esquerda só depois de rolar), a
     rolagem encaixa na coluna, o fundo arrasta com o mouse e as pílulas embaixo dizem quais
     colunas estão à vista. A coluna comprida rola por dentro, sem vão embaixo do quadro. -->
<Story name="ManyColumns" asChild>
  <div class="h-[560px] w-full max-w-[900px]">
    <KanbanScroller data={{ columns: [...many] }}>
      {@render columnsOf(many, 12)}
    </KanbanScroller>
  </div>
</Story>

<!-- Tudo cabe: nem seta, nem indicador. -->
<Story name="AllColumnsFit" asChild>
  <div class="h-[420px] w-full">
    <KanbanScroller data={{ columns: many.slice(0, 2).map((column) => ({ id: column.id, title: column.title })) }}>
      {@render columnsOf(many.slice(0, 2), 2)}
    </KanbanScroller>
  </div>
</Story>
