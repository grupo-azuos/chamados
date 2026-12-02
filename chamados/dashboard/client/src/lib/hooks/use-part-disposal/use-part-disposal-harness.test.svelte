<script lang="ts">
  import { type Part } from '@template/shared/schemas/part.schema';
  import { QueryClient, setQueryClientContext } from '@tanstack/svelte-query';

  import { type PartDisposalModel, usePartDisposalModel } from './use-part-disposal.svelte';

  let {
    part,
    onSaved,
    onReady,
  }: {
    part: Part;
    onSaved: () => void;
    onReady: (model: PartDisposalModel) => void;
  } = $props();

  setQueryClientContext(new QueryClient({ defaultOptions: { queries: { retry: false } } }));

  // svelte-ignore state_referenced_locally
  onReady(usePartDisposalModel({ part, onSaved }));
</script>
