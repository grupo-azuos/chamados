<script lang="ts">
  /** O casulo do teste: a faixa com três colunas marcadas e um botão entre elas. */
  import KanbanScroller from './azuos-kanban-scroller.svelte';

  const columns = [
    { id: 'open', title: 'Abertos' },
    { id: 'doing', title: 'Em atendimento' },
    { id: 'done', title: 'Resolvidos' },
  ];
</script>

<KanbanScroller data={{ columns }} ui={{ ariaLabel: 'Colunas' }}>
  {#each columns as column (column.id)}
    <section data-slot="kanban-column" aria-label={column.title} class="w-80 shrink-0">{column.title}</section>
  {/each}
  <div><button type="button">Nova situação</button></div>
</KanbanScroller>
