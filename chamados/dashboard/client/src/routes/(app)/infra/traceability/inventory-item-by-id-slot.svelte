<script lang="ts" module>
  /** Ponte MVVM entre o hook do Inventário e o diálogo somente leitura sobre o mapa. */
  export type InventoryItemByIdSlotProps = {
    data: { id: number };
    actions: {
      onClose: () => void;
      onOpenInventory: () => void;
    };
  };
</script>

<script lang="ts">
  import { useInventoryItemByIdModel } from '$lib/hooks/use-inventory-list/use-inventory-list.svelte';
  import InventoryDetailDialog from './components/azuos-inventory-detail-dialog/azuos-inventory-detail-dialog.svelte';

  let { data, actions }: InventoryItemByIdSlotProps = $props();

  // svelte-ignore state_referenced_locally
  const record = useInventoryItemByIdModel(data.id);
</script>

<InventoryDetailDialog
  data={{ item: record.item }}
  state={{ isLoading: record.isLoading, error: record.error }}
  {actions}
/>
