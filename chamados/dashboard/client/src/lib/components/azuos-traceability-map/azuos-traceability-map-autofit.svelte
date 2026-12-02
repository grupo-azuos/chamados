<!--
  @component
  Reenquadra o mapa (`fitView`) quando o conjunto de nós muda (troca de foco ou clique em filtro).
-->
<script lang="ts">
  import { useSvelteFlow } from '@xyflow/svelte';

  let { fitKey }: { fitKey: string } = $props();

  const { fitView } = useSvelteFlow();

  $effect(() => {
    void fitKey;
    const frame = requestAnimationFrame(() => {
      void fitView({ padding: 0.12, duration: 200 });
    });

    return () => cancelAnimationFrame(frame);
  });
</script>
