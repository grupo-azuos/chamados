import { type NotificationSetting } from '@template/shared/schemas/notification.schema';
import { render, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-notification-settings-harness.test.svelte';
import { type useNotificationSettingsModel } from './use-notification-settings.svelte';

type NotificationSettingsModel = ReturnType<typeof useNotificationSettingsModel>;

vi.mock('$lib/api/notifications.api', () => ({
  notificationsApi: { settings: vi.fn(), saveSettings: vi.fn() },
}));

const { notificationsApi } = await import('$lib/api/notifications.api');

const SETTINGS: NotificationSetting[] = [
  { topic: 'ticket.opened', isEnabled: true, severity: 'important' },
  { topic: 'system.release', isEnabled: true, severity: 'info' },
];

async function mountModel(canManage = true): Promise<NotificationSettingsModel> {
  let model!: NotificationSettingsModel;
  render(Harness, {
    props: { canManage, onReady: (ready: NotificationSettingsModel) => (model = ready) },
  });
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return model;
}

beforeEach(() => {
  vi.mocked(notificationsApi.settings).mockReset().mockResolvedValue({ items: SETTINGS });
  vi.mocked(notificationsApi.saveSettings).mockReset();
});

describe('useNotificationSettingsModel', () => {
  // feliz
  it('keeps the changes in a draft and saves them all at once', async () => {
    const answer = [
      { ...SETTINGS[0]!, isEnabled: false },
      { ...SETTINGS[1]!, severity: 'normal' as const },
    ];
    vi.mocked(notificationsApi.saveSettings).mockResolvedValue({ items: answer });
    const model = await mountModel();

    model.actions.onToggle('ticket.opened', false);
    model.actions.onSeverityChange('system.release', 'normal');

    await waitFor(() => expect(model.state.isDirty).toBe(true));
    expect(model.data.settings).toEqual(answer);
    model.actions.onSave();

    await waitFor(() => expect(model.state.savedAt).not.toBeNull());
    expect(notificationsApi.saveSettings).toHaveBeenCalledWith({ settings: answer });
    expect(model.state.isDirty).toBe(false);
  });

  it('throws the draft away on discard', async () => {
    const model = await mountModel();

    model.actions.onToggle('ticket.opened', false);
    model.actions.onDiscard();

    await waitFor(() => expect(model.state.isDirty).toBe(false));
    expect(model.data.settings).toEqual(SETTINGS);
  });

  // triste
  it('does not even ask the server when the person is not an administrator', async () => {
    const model = await mountModel(false);

    expect(notificationsApi.settings).not.toHaveBeenCalled();
    expect(model.state.canManage).toBe(false);
    expect(model.data.settings).toEqual([]);
  });

  it('keeps the draft and says why when saving is refused', async () => {
    vi.mocked(notificationsApi.saveSettings).mockRejectedValue(
      new ApiError(403, 'Escolher o que o sistema notifica é do administrador.'),
    );
    const model = await mountModel();

    model.actions.onToggle('ticket.opened', false);
    model.actions.onSave();

    await waitFor(() =>
      expect(model.state.error).toBe('Escolher o que o sistema notifica é do administrador.'),
    );
    expect(model.state.isDirty).toBe(true);
  });

  it('ignores a subject that is not on the list, and saving with nothing changed', async () => {
    const model = await mountModel();

    model.actions.onToggle('maintenance.done', false);
    model.actions.onSave();

    expect(model.state.isDirty).toBe(false);
    expect(notificationsApi.saveSettings).not.toHaveBeenCalled();
  });
});
