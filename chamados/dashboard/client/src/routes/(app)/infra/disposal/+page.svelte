<script lang="ts">
  import ArchivedList from '$lib/components/azuos-archived-list/azuos-archived-list.svelte';
  import DisposalDialog from '$lib/components/azuos-disposal-dialog/azuos-disposal-dialog.svelte';
  import { useArchivedDisposalsModel } from '$lib/hooks/use-archived-items/use-archived-items.svelte';
  import { useDisposalListModel } from '$lib/hooks/use-disposal-list/use-disposal-list.svelte';
  import DisposalDetailDialog from './components/azuos-disposal-detail-dialog/azuos-disposal-detail-dialog.svelte';
  import DisposalListView from './components/azuos-disposal-list-view/azuos-disposal-list-view.svelte';

  /** A rota só compõe: chama o model unificado do Descarte e entrega para as views (CONTRIBUTING §3). */
  const disposal = useDisposalListModel();
  const reversed = useArchivedDisposalsModel();
  const isDialogOpen = $derived(disposal.state.isRegistering || disposal.data.editing !== null);
</script>

<svelte:head>
  <title>Descarte</title>
</svelte:head>

<DisposalListView data={disposal.data} state={disposal.state} actions={disposal.actions} />

<!-- O descarte estornado (peça do estoque ou item livre) volta daqui com o "Desfazer". -->
<ArchivedList
  data={{ ...reversed.data, title: 'Descartes estornados' }}
  ui={{ className: 'mt-6' }}
  state={reversed.state}
  actions={reversed.actions}
/>

{#if disposal.data.inspecting}
  <DisposalDetailDialog
    data={{ entry: disposal.data.inspecting }}
    state={{ canRegister: disposal.state.canRegister }}
    actions={{
      onClose: disposal.actions.onCloseDetail,
      onOpenComputer: disposal.actions.onOpenComputer,
      onOpenTicket: disposal.actions.onOpenTicket,
      onOpenParts: disposal.actions.onOpenParts,
      onEdit: disposal.actions.onEdit,
      onAskRestore: disposal.actions.onAskRestore,
    }}
  />
{/if}

{#if isDialogOpen}
  {#key disposal.data.editing?.key ?? 'new'}
    <DisposalDialog
      data={{
        computers: disposal.data.computerOptions,
        parts: disposal.data.partOptions,
        tickets: disposal.data.ticketOptions,
        categories: disposal.data.categoryOptions,
        reasons: disposal.data.reasonOptions,
        editing: disposal.data.editing,
      }}
      state={{
        isOpen: true,
        isConfirming: disposal.state.isSavingDisposal,
        isLoadingOptions: disposal.state.isLoadingOptions,
        isCreatingCategory: disposal.state.isCreatingCategory,
        isCreatingReason: disposal.state.isCreatingReason,
        error: disposal.state.disposalError,
        categoryError: disposal.state.categoryError,
        reasonError: disposal.state.reasonError,
      }}
      actions={{
        onConfirm: disposal.actions.onConfirmDisposal,
        onUpdateManual: disposal.actions.onUpdateManual,
        onCreateCategory: disposal.actions.onCreateCategory,
        onCreateReason: disposal.actions.onCreateReason,
        onCancel: disposal.actions.onCancelDisposal,
      }}
    />
  {/key}
{/if}
