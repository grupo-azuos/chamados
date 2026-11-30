<!--
  @component
  "O QUE NOTIFICAR" — a seção do administrador no perfil. Cada assunto do catálogo: ligado ou não,
  e com que nível. O ícone ao lado mostra a cara que a equipe vai ver no sininho. A escolha vale
  para todo mundo e só é gravada no Salvar. É a mesma do Paralegal, em Svelte.

  Para quem não administra, não desenha nada.

  - `data.settings`: os assuntos, com a escolha atual (o rascunho por cima do que está salvo).
  - `state`: se pode mexer, carregando, salvando, se há mudança, o erro e quando salvou.
  - `actions`: ligar/desligar, trocar o nível, salvar e desfazer.
-->
<script lang="ts" module>
  import {
    type NotificationSetting,
    type NotificationSeverity,
    type NotificationTopic,
  } from '@template/shared/schemas/notification.schema';

  export type AzuosNotificationSettingsViewProps = {
    data: { settings: NotificationSetting[] };
    state: {
      canManage: boolean;
      isLoading: boolean;
      isSaving: boolean;
      isDirty: boolean;
      error: string | null;
      savedAt: number | null;
    };
    actions: {
      onToggle: (topic: NotificationTopic, isEnabled: boolean) => void;
      onSeverityChange: (topic: NotificationTopic, severity: NotificationSeverity) => void;
      onSave: () => void;
      onDiscard: () => void;
    };
  };
</script>

<script lang="ts">
  import BellRing from '@lucide/svelte/icons/bell-ring';
  import Save from '@lucide/svelte/icons/save';
  import { NOTIFICATION_SEVERITIES, NOTIFICATION_TOPICS } from '@template/shared/schemas/notification.schema';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import CheckboxField from '$lib/components/azuos-checkbox-field/azuos-checkbox-field.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import SelectField from '$lib/components/azuos-select-field/azuos-select-field.svelte';
  import { cn } from '$lib/utils/cn';
  import { notificationLook } from '$lib/utils/notification-style.util';

  /* `state` (o prop) precisa de outro nome aqui dentro: um binding local chamado `state` faz o
     compilador ler `$state(...)` como inscrição numa store `state`, em vez da rune. */
  let { data, state: viewState, actions }: AzuosNotificationSettingsViewProps = $props();

  const SEVERITY_OPTIONS = NOTIFICATION_SEVERITIES.map((severity) => ({
    value: severity,
    label: notificationLook(severity).label,
    icon: notificationLook(severity).icon,
  }));
</script>

{#snippet body()}
  <div class="flex flex-col gap-4 pb-1">
    {#if viewState.isLoading}
      <p class="text-muted-foreground text-sm">Carregando…</p>
    {/if}

    <ul class="divide-border/60 divide-y">
      {#each data.settings as setting (setting.topic)}
        {@const topic = NOTIFICATION_TOPICS[setting.topic]}
        {@const look = notificationLook(setting.severity)}
        {@const Icon = look.icon}
        <li class="flex flex-wrap items-center gap-3 py-3">
          <CheckboxField
            data={{
              label: topic.label,
              name: `notify-${setting.topic}`,
              isChecked: setting.isEnabled,
              description: topic.description,
            }}
            ui={{ className: 'min-w-64 flex-1' }}
            state={{ isDisabled: viewState.isSaving }}
            actions={{ onChange: (isChecked) => actions.onToggle(setting.topic, isChecked) }}
          />
          <span
            data-slot="severity-icon"
            aria-hidden="true"
            class={cn(
              'rounded-icon flex size-8 items-center justify-center',
              setting.isEnabled ? look.tone.dot : 'bg-muted text-muted-foreground',
            )}
          >
            <Icon class="size-4" />
          </span>
          <SelectField
            data={{ value: setting.severity, options: SEVERITY_OPTIONS }}
            ui={{ ariaLabel: `Nível de ${topic.label}`, className: 'w-44' }}
            state={{ isDisabled: !setting.isEnabled || viewState.isSaving }}
            actions={{
              onChange: (value) => actions.onSeverityChange(setting.topic, value as NotificationSeverity),
            }}
          />
        </li>
      {/each}
    </ul>

    {#if viewState.error}
      <p role="alert" class="text-destructive text-sm font-medium">{viewState.error}</p>
    {/if}
    {#if viewState.savedAt}
      <p role="status" class="text-success text-sm font-medium">Salvo. A equipe passa a receber assim.</p>
    {/if}

    <div class="flex justify-end gap-2">
      <ActionButton
        data={{ label: 'Desfazer mudanças' }}
        ui={{ variant: 'secondary' }}
        state={{ isDisabled: !viewState.isDirty || viewState.isSaving }}
        actions={{ onClick: actions.onDiscard }}
      />
      <ActionButton
        data={{ label: 'Salvar', loadingLabel: 'Salvando…' }}
        ui={{ icon: Save }}
        state={{ isDisabled: !viewState.isDirty, isLoading: viewState.isSaving }}
        actions={{ onClick: actions.onSave }}
      />
    </div>
  </div>
{/snippet}

{#if viewState.canManage}
  <ContentCard
    data={{
      label: 'O que notificar',
      title: 'O que notificar',
      meta: 'Vale para todo mundo que usa o sistema. Desligado, o assunto não aparece no sininho de ninguém.',
    }}
    ui={{ icon: BellRing, iconTone: 'yellow', slot: 'notification-settings' }}
    {body}
  />
{/if}
