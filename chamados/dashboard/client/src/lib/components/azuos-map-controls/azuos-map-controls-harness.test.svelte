<script lang="ts">
  import { SvelteFlow, SvelteFlowProvider } from '@xyflow/svelte';

  import MapControls, { type AzuosMapControlsProps } from './azuos-map-controls.svelte';

  let { data, state: controlState, actions }: AzuosMapControlsProps = $props();

  let nodes = $state.raw([{ id: 'n-1', position: { x: 0, y: 0 }, data: { label: 'Item' } }]);
  let edges = $state.raw([]);
</script>

<div class="h-80 w-96">
  <SvelteFlowProvider>
    <SvelteFlow bind:nodes bind:edges proOptions={{ hideAttribution: true }}>
      <MapControls {data} state={controlState} {actions} />
    </SvelteFlow>
  </SvelteFlowProvider>
</div>
