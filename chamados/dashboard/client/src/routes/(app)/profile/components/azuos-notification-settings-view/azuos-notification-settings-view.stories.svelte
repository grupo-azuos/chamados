<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import {
    NOTIFICATION_TOPIC_KEYS,
    NOTIFICATION_TOPICS,
    type NotificationSetting,
  } from '@template/shared/schemas/notification.schema';

  import NotificationSettingsView from './azuos-notification-settings-view.svelte';

  /* O catálogo inteiro, com o padrão; a versão nova desligada para mostrar o nível travado. */
  const settings: NotificationSetting[] = NOTIFICATION_TOPIC_KEYS.map((topic) => ({
    topic,
    isEnabled: topic !== 'system.release',
    severity: NOTIFICATION_TOPICS[topic].severity,
  }));

  const state = {
    canManage: true,
    isLoading: false,
    isSaving: false,
    isDirty: false,
    error: null,
    savedAt: null,
  };

  const actions = {
    onToggle: () => {},
    onSeverityChange: () => {},
    onSave: () => {},
    onDiscard: () => {},
  };

  const { Story } = defineMeta({
    title: 'Profile/AzuosNotificationSettingsView',
    component: NotificationSettingsView,
  });
</script>

<Story name="Default" args={{ data: { settings }, state, actions }} />

<Story name="Changed" args={{ data: { settings }, state: { ...state, isDirty: true }, actions }} />

<Story name="Saving" args={{ data: { settings }, state: { ...state, isDirty: true, isSaving: true }, actions }} />

<Story name="Saved" args={{ data: { settings }, state: { ...state, savedAt: Date.now() }, actions }} />

<Story name="Loading" args={{ data: { settings: [] }, state: { ...state, isLoading: true }, actions }} />

<Story
  name="Error"
  args={{
    data: { settings },
    state: { ...state, isDirty: true, error: 'Escolher o que o sistema notifica é do administrador.' },
    actions,
  }}
/>

<!-- Caso limite: um só assunto, numa coluna estreita. -->
<Story name="OneSubjectNarrow" args={{ data: { settings: settings.slice(0, 1) }, state, actions }}>
  {#snippet template(args)}
    <div class="w-80"><NotificationSettingsView {...args} /></div>
  {/snippet}
</Story>
