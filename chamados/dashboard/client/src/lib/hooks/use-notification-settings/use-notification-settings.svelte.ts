import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import {
  type NotificationSetting,
  type NotificationSettingList,
  type NotificationSeverity,
  type NotificationTopic,
} from '@template/shared/schemas/notification.schema';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { notificationsApi } from '$lib/api/notifications.api';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';

const SETTINGS_KEY = ['notifications', 'settings'] as const;

/**
 * "O QUE NOTIFICAR" — a seção do administrador no perfil. Cada assunto do catálogo, ligado ou
 * não, com o nível. A escolha vale para todo mundo, por isso só o administrador mexe (o servidor
 * recusa os outros de qualquer jeito, e para eles a consulta nem sai). Sem marcação.
 *
 * As mudanças ficam num rascunho até o Salvar: ligar e desligar dez assuntos não pode virar dez
 * gravações, nem deixar meio caminho gravado se a pessoa desistir.
 */
export function useNotificationSettingsModel(input: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const canManage = input.canManage;
  const draft = new SvelteMap<NotificationTopic, NotificationSetting>();
  let savedAt = $state<number | null>(null);

  const saved = mirrorStore(
    createQuery(
      writable({ queryKey: SETTINGS_KEY, queryFn: notificationsApi.settings, enabled: canManage }),
    ),
  );
  const save = mirrorStore(
    createMutation({
      mutationFn: () => notificationsApi.saveSettings({ settings: [...draft.values()] }),
      onSuccess: (response: NotificationSettingList) => {
        queryClient.setQueryData(SETTINGS_KEY, response);
        draft.clear();
        savedAt = Date.now();
      },
    }),
  );

  const settings = $derived(
    (saved.current.data?.items ?? []).map((item) => draft.get(item.topic) ?? item),
  );

  function patch(topic: NotificationTopic, change: Partial<NotificationSetting>): void {
    const current = settings.find((item) => item.topic === topic);
    if (!current) return;

    draft.set(topic, { ...current, ...change });
    savedAt = null;
  }

  return {
    get data() {
      return { settings };
    },
    get state() {
      return {
        canManage,
        isLoading: canManage && saved.current.isPending,
        isSaving: save.current.isPending,
        isDirty: draft.size > 0,
        error: readError(saved.current.error) ?? readError(save.current.error),
        savedAt,
      };
    },
    actions: {
      onToggle: (topic: NotificationTopic, isEnabled: boolean) => patch(topic, { isEnabled }),
      onSeverityChange: (topic: NotificationTopic, severity: NotificationSeverity) =>
        patch(topic, { severity }),
      onSave: () => {
        if (draft.size > 0 && !save.current.isPending) save.current.mutate();
      },
      onDiscard: () => {
        draft.clear();
        save.current.reset();
      },
    },
  };
}
