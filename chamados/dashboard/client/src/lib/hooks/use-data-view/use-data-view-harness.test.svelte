<script lang="ts">
  import { type DataViewConfig, type DataViewModel, type DataViewOptions, useDataView } from './use-data-view.svelte';

  type Row = { id: number; title: string; owner: string; status: 'open' | 'done'; late: boolean };

  let {
    onReady,
    getRows,
    config,
    options,
  }: {
    onReady: (model: DataViewModel<Row>) => void;
    getRows: () => Row[];
    config: DataViewConfig<Row>;
    options?: DataViewOptions;
  } = $props();

  // svelte-ignore state_referenced_locally
  onReady(useDataView(() => getRows(), config, options));
</script>
