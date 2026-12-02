<script lang="ts" module>
  /** O detalhe do descarte a partir da chave (`computer:7`, `part:42`, `manual:15`), sobre o mapa. */
  export type DisposalDetailByKeySlotProps = {
    entryKey: string;
    onClose: () => void;
    onOpenComputer: (computerId: number) => void;
    onOpenTicket: (ticketId: number) => void;
    onOpenParts: () => void;
  };
</script>

<script lang="ts">
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import ExpandableScreen from '$lib/components/azuos-expandable-screen/azuos-expandable-screen.svelte';
  import LoadingState from '$lib/components/azuos-loading-state/azuos-loading-state.svelte';
  import { useDisposalEntryByKeyModel } from '$lib/hooks/use-traceability/use-traceability.svelte';
  import DisposalDetailDialog from './components/azuos-disposal-detail-dialog/azuos-disposal-detail-dialog.svelte';

  let {
    entryKey,
    onClose,
    onOpenComputer,
    onOpenTicket,
    onOpenParts,
  }: DisposalDetailByKeySlotProps = $props();

  // svelte-ignore state_referenced_locally
  const disposal = useDisposalEntryByKeyModel(entryKey);
</script>

{#if disposal.entry}
  <DisposalDetailDialog
    data={{ entry: disposal.entry }}
    state={{ canRegister: false }}
    actions={{ onClose, onOpenComputer, onOpenTicket, onOpenParts }}
  />
{:else if disposal.isLoading}
  <ExpandableScreen data={{ title: 'Descarte' }} state={{ isOpen: true }} actions={{ onClose }}>
    <div class="p-6"><LoadingState data={{ label: 'Carregando detalhes do descarte…' }} /></div>
  </ExpandableScreen>
{:else}
  <ExpandableScreen data={{ title: 'Descarte' }} state={{ isOpen: true }} actions={{ onClose }}>
    <div class="p-6">
      <ErrorState
        data={{ message: disposal.error ?? 'Registro de descarte não encontrado.' }}
        ui={{ variant: 'inline' }}
      />
    </div>
  </ExpandableScreen>
{/if}
