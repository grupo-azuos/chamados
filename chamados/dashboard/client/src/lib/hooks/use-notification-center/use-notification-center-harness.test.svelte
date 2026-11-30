<script lang="ts">
  import { QueryClient, setQueryClientContext } from '@tanstack/svelte-query';

  import { useNotificationCenterModel } from './use-notification-center.svelte';

  type NotificationCenterModel = ReturnType<typeof useNotificationCenterModel>;

  /** Mesmo apoio dos demais view-models: o model precisa de um componente para existir. */
  let { onReady }: { onReady: (model: NotificationCenterModel) => void } = $props();

  setQueryClientContext(
    new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }),
  );

  // svelte-ignore state_referenced_locally
  onReady(useNotificationCenterModel());
</script>
