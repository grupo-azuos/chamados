<script lang="ts">
  /**
   * A tela de dados recebe os cards, a tabela e o quadro por snippet — e snippet só se escreve
   * dentro de um componente. Este casulo monta uma tela pequena para o teste olhar.
   */
  import DataView, { type AzuosDataViewProps } from './azuos-data-view.svelte';

  let { props, withBoard = false }: { props: Omit<AzuosDataViewProps, 'cards' | 'table'>; withBoard?: boolean } =
    $props();
</script>

{#snippet cards()}
  <article>Card da peça</article>
{/snippet}

{#snippet table()}
  <table><tbody><tr><td>Linha da peça</td></tr></tbody></table>
{/snippet}

{#snippet board()}
  <div>Quadro das peças</div>
{/snippet}

{#snippet intro()}
  <p>Quadro antes dos números</p>
{/snippet}

{#snippet headerActions()}
  <button type="button">Cadastrar peça</button>
{/snippet}

<DataView {...props} {cards} {table} {headerActions} {intro} board={withBoard ? board : undefined} />
