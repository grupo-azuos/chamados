<script lang="ts">
  import { QueryClient, setQueryClientContext } from '@tanstack/svelte-query';

  import {
    type TicketDisposalTarget,
    type TicketDisposalsModel,
    useTicketDisposalsModel,
  } from './use-ticket-disposals.svelte';

  let {
    ticket,
    onReady,
  }: {
    ticket: TicketDisposalTarget;
    onReady: (model: TicketDisposalsModel) => void;
  } = $props();

  setQueryClientContext(new QueryClient({ defaultOptions: { queries: { retry: false } } }));

  // svelte-ignore state_referenced_locally
  onReady(useTicketDisposalsModel(ticket));
</script>
