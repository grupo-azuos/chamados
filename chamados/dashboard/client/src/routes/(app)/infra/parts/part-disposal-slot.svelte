<script lang="ts" module>
  import { type Part } from '@template/shared/schemas/part.schema';

  /** Ponte entre o Estoque e o diálogo de descarte direto de uma peça. */
  export type PartDisposalSlotProps = {
    part: Part;
    onClose: () => void;
  };
</script>

<script lang="ts">
  import DisposalDialog from '$lib/components/azuos-disposal-dialog/azuos-disposal-dialog.svelte';
  import { usePartDisposalModel } from '$lib/hooks/use-part-disposal/use-part-disposal.svelte';

  let { part, onClose }: PartDisposalSlotProps = $props();

  // svelte-ignore state_referenced_locally
  const model = usePartDisposalModel({ part, onSaved: onClose });
</script>

<DisposalDialog
  data={model.data}
  state={{ ...model.state, isOpen: true }}
  actions={{
    onConfirm: model.actions.onConfirm,
    onCreateCategory: model.actions.onCreateCategory,
    onCreateReason: model.actions.onCreateReason,
    onCancel: () => (model.state.isConfirming ? undefined : onClose()),
  }}
/>
