<script lang="ts">
  import { QueryClient, setQueryClientContext } from '@tanstack/svelte-query';

  import { useNotificationCenterModel } from './use-notification-center.svelte';

  type NotificationCenterModel = ReturnType<typeof useNotificationCenterModel>;

  /** Mesmo apoio dos demais view-models: o model precisa de um componente para existir. */
  let {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    }),
    onReady,
  }: { queryClient?: QueryClient; onReady: (model: NotificationCenterModel) => void } = $props();

  // svelte-ignore state_referenced_locally
  setQueryClientContext(queryClient);

  // svelte-ignore state_referenced_locally
  onReady(useNotificationCenterModel({ userId: 'u-ana', historyHref: '/profile?notifications=all' }));
</script>
