<script lang="ts" module>
  /** Ponte MVVM do detalhe do descarte a partir da chave (`computer:7`, `part:42`, `manual:15`). */
  export type DisposalDetailByKeySlotProps = {
    data: { entryKey: string };
    actions: {
      onClose: () => void;
      onOpenComputer: (computerId: number) => void;
      onOpenTicket: (ticketId: number) => void;
      onOpenParts: () => void;
    };
  };
</script>

<script lang="ts">
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import ExpandableScreen from '$lib/components/azuos-expandable-screen/azuos-expandable-screen.svelte';
  import LoadingState from '$lib/components/azuos-loading-state/azuos-loading-state.svelte';
  import { useDisposalByKeyModel } from '$lib/hooks/use-disposal-list/use-disposal-list.svelte';
  import DisposalDetailDialog from './components/azuos-disposal-detail-dialog/azuos-disposal-detail-dialog.svelte';

  let { data, actions }: DisposalDetailByKeySlotProps = $props();

  // svelte-ignore state_referenced_locally
  const disposal = useDisposalByKeyModel(data.entryKey);
</script>

{#if disposal.entry}
  <DisposalDetailDialog
    data={{ entry: disposal.entry }}
    state={{ canRegister: false }}
    {actions}
  />
{:else if disposal.isLoading}
  <ExpandableScreen
    data={{ title: 'Descarte' }}
    state={{ isOpen: true }}
    actions={{ onClose: actions.onClose }}
  >
    <div class="p-6"><LoadingState data={{ label: 'Carregando detalhes do descarte…' }} /></div>
  </ExpandableScreen>
{:else}
  <ExpandableScreen
    data={{ title: 'Descarte' }}
    state={{ isOpen: true }}
    actions={{ onClose: actions.onClose }}
  >
    <div class="p-6">
      <ErrorState
        data={{ message: disposal.error ?? 'Registro de descarte não encontrado.' }}
        ui={{ variant: 'inline' }}
      />
    </div>
  </ExpandableScreen>
{/if}
