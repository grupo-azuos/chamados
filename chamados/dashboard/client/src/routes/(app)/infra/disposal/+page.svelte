<script lang="ts">
  import DisposalDialog from '$lib/components/azuos-disposal-dialog/azuos-disposal-dialog.svelte';
  import { useDisposalListModel } from '$lib/hooks/use-disposal-list/use-disposal-list.svelte';
  import DisposalListView from './components/azuos-disposal-list-view/azuos-disposal-list-view.svelte';

  /** A rota só compõe: chama o model unificado do Descarte e entrega para as views (CONTRIBUTING §3). */
  const disposal = useDisposalListModel();
</script>

<svelte:head>
  <title>Descarte</title>
</svelte:head>

<DisposalListView data={disposal.data} state={disposal.state} actions={disposal.actions} />

{#if disposal.state.isRegistering}
  <DisposalDialog
    data={{
      computers: disposal.data.computerOptions,
      parts: disposal.data.partOptions,
      tickets: disposal.data.ticketOptions,
    }}
    state={{
      isOpen: true,
      isConfirming: disposal.state.isSavingDisposal,
      isLoadingOptions: disposal.state.isLoadingOptions,
      error: disposal.state.disposalError,
    }}
    actions={{
      onConfirm: disposal.actions.onConfirmDisposal,
      onCancel: disposal.actions.onCancelDisposal,
    }}
  />
{/if}
