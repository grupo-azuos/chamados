<script lang="ts">
  import { QueryClient, setQueryClientContext } from '@tanstack/svelte-query';

  import { useNotificationSettingsModel } from './use-notification-settings.svelte';

  type NotificationSettingsModel = ReturnType<typeof useNotificationSettingsModel>;

  /** Mesmo apoio dos demais view-models: o model precisa de um componente para existir. */
  let {
    canManage,
    onReady,
  }: { canManage: boolean; onReady: (model: NotificationSettingsModel) => void } = $props();

  setQueryClientContext(
    new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }),
  );

  // svelte-ignore state_referenced_locally
  onReady(useNotificationSettingsModel({ canManage }));
</script>
