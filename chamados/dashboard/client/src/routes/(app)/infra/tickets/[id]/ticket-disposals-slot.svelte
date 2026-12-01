<script lang="ts" module>
  import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
  import { type Ticket } from '@template/shared/schemas/ticket.schema';

  export type TicketDisposalsSlotProps = {
    ticket: Ticket;
  };

  function revertCopyOf(entry: DisposalEntry | null) {
    if (!entry) {
      return { title: '', description: '', confirmLabel: 'Confirmar', confirmingLabel: 'Aguarde…' };
    }
    if (entry.origin === 'computer') {
      return {
        title: 'Devolver esta máquina para Máquinas?',
        description: `${entry.name} volta para as listas ativas e o motivo do descarte é apagado.`,
        confirmLabel: 'Voltar para Máquinas',
        confirmingLabel: 'Devolvendo…',
      };
    }
    if (entry.origin === 'part') {
      return {
        title: 'Estornar esta peça para o estoque?',
        description: `${entry.quantity} un. de ${entry.name} voltam para o saldo do estoque.`,
        confirmLabel: 'Estornar para o estoque',
        confirmingLabel: 'Estornando…',
      };
    }

    return {
      title: 'Remover este item do descarte?',
      description: `${entry.name} sai da lista de descarte, mantendo o histórico de auditoria.`,
      confirmLabel: 'Remover do descarte',
      confirmingLabel: 'Removendo…',
    };
  }
</script>

<script lang="ts">
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import DisposalDialog from '$lib/components/azuos-disposal-dialog/azuos-disposal-dialog.svelte';
  import TicketDisposalsSection from '$lib/components/azuos-ticket-disposals-section/azuos-ticket-disposals-section.svelte';
  import { useTicketDisposalsModel } from '$lib/hooks/use-ticket-disposals/use-ticket-disposals.svelte';

  let { ticket }: TicketDisposalsSlotProps = $props();

  // svelte-ignore state_referenced_locally
  const model = useTicketDisposalsModel(ticket);
  const revertCopy = $derived(revertCopyOf(model.data.restoring));
</script>

<TicketDisposalsSection
  data={{ entries: model.data.entries }}
  ui={{ className: 'mt-5' }}
  state={{
    isLoading: model.state.isLoading,
    canWrite: model.state.canWrite,
    revertingKey: model.state.revertingKey,
    error: model.state.error,
    actionError: model.state.actionError,
  }}
  actions={{
    onRegister: model.actions.onRegister,
    onOpenDisposal: model.actions.onOpenDisposal,
    onOpenComputer: model.actions.onOpenComputer,
    onRevert: model.actions.onAskRevert,
  }}
/>

{#if model.state.isRegistering}
  <DisposalDialog
    data={{
      computers: model.data.computerOptions,
      parts: model.data.partOptions,
      tickets: model.data.ticketOptions,
      categories: model.data.categoryOptions,
      reasons: model.data.reasonOptions,
      defaults: model.data.defaults,
    }}
    state={{
      isOpen: true,
      isConfirming: model.state.isSavingDisposal,
      isLoadingOptions: model.state.isLoadingOptions,
      isCreatingCategory: model.state.isCreatingCategory,
      isCreatingReason: model.state.isCreatingReason,
      error: model.state.disposalError,
      categoryError: model.state.categoryError,
      reasonError: model.state.reasonError,
    }}
    actions={{
      onConfirm: model.actions.onConfirmDisposal,
      onCreateCategory: model.actions.onCreateCategory,
      onCreateReason: model.actions.onCreateReason,
      onCancel: model.actions.onCancelDisposal,
    }}
  />
{/if}

<ConfirmDialog
  data={revertCopy}
  state={{
    isOpen: model.data.restoring !== null,
    isConfirming: model.state.isReverting,
    error: model.state.actionError,
  }}
  actions={{
    onConfirm: model.actions.onConfirmRevert,
    onCancel: model.actions.onCancelRevert,
  }}
/>
