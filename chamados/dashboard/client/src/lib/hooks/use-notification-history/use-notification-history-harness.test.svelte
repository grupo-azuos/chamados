<script lang="ts">
  import { QueryClient, setQueryClientContext } from '@tanstack/svelte-query';

  import { useNotificationHistoryModel } from './use-notification-history.svelte';

  type NotificationHistoryModel = ReturnType<typeof useNotificationHistoryModel>;

  /** Mesmo apoio dos demais view-models: o model precisa de um componente para existir. */
  let {
    startExpanded = false,
    onReady,
  }: { startExpanded?: boolean; onReady: (model: NotificationHistoryModel) => void } = $props();

  setQueryClientContext(
    new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }),
  );

  // svelte-ignore state_referenced_locally
  onReady(useNotificationHistoryModel({ startExpanded }));
</script>
