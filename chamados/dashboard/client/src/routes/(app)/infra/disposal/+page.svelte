<script lang="ts">
  import DisposalListView from './components/azuos-disposal-list-view/azuos-disposal-list-view.svelte';
  import { useDisposalListModel } from '$lib/hooks/use-disposal-list/use-disposal-list.svelte';
  import ComputerDisposalDialog from '$lib/components/azuos-computer-disposal-dialog/azuos-computer-disposal-dialog.svelte';

  /**
   * A rota só compõe: chama o model e entrega para a view (CONTRIBUTING §3).
   *
   * Não há estado de tela aqui — descartar acontece na ficha da máquina, e a única escrita
   * desta tela (devolver ao inventário) mora no próprio view-model.
   */
  const disposal = useDisposalListModel();
</script>

<svelte:head>
  <title>Descarte</title>
</svelte:head>

<DisposalListView data={disposal.data} state={disposal.state} actions={disposal.actions} />

{#if disposal.state.isRegistering}
  <ComputerDisposalDialog
    data={{ computers: disposal.data.disposalOptions }}
    state={{ isOpen: true, isConfirming: disposal.state.isSavingDisposal,
      isLoadingComputers: disposal.state.isLoadingOptions, error: disposal.state.disposalError }}
    actions={{ onConfirm: disposal.actions.onConfirmDisposal, onCancel: disposal.actions.onCancelDisposal }}
  />
{/if}
