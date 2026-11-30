import { type NotificationSetting } from '@template/shared/schemas/notification.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { type ComponentProps } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import NotificationSettingsView from './azuos-notification-settings-view.svelte';

const SETTINGS: NotificationSetting[] = [
  { topic: 'ticket.opened', isEnabled: true, severity: 'important' },
  { topic: 'system.release', isEnabled: false, severity: 'info' },
];

type ViewState = ComponentProps<typeof NotificationSettingsView>['state'];

const STATE: ViewState = {
  canManage: true,
  isLoading: false,
  isSaving: false,
  isDirty: false,
  error: null,
  savedAt: null,
};

function setup(state: Partial<ViewState> = {}) {
  const actions = {
    onToggle: vi.fn(),
    onSeverityChange: vi.fn(),
    onSave: vi.fn(),
    onDiscard: vi.fn(),
  };
  render(NotificationSettingsView, {
    props: { data: { settings: SETTINGS }, state: { ...STATE, ...state }, actions },
  });

  return actions;
}

describe('AzuosNotificationSettingsView', () => {
  // feliz
  it('lists every subject with whether it notifies and the level', () => {
    setup();

    expect(screen.getByRole('checkbox', { name: /Chamado aberto/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Versão nova do sistema/ })).not.toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Nível de Chamado aberto' })).toHaveTextContent(
      'Importante',
    );
  });

  it('turns a subject off and saves the changes', async () => {
    const actions = setup({ isDirty: true });

    await userEvent.click(screen.getByRole('checkbox', { name: /Chamado aberto/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(actions.onToggle).toHaveBeenCalledWith('ticket.opened', false);
    expect(actions.onSave).toHaveBeenCalledOnce();
  });

  it('says it was saved', () => {
    setup({ savedAt: Date.now() });

    expect(screen.getByRole('status')).toHaveTextContent('Salvo.');
  });

  // triste
  it('draws nothing for whoever is not an administrator', () => {
    setup({ canManage: false });

    expect(screen.queryByText('O que notificar')).toBeNull();
  });

  it('cannot save without a change, and the level of a disabled subject is locked', () => {
    setup();

    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    expect(
      screen.getByRole('combobox', { name: 'Nível de Versão nova do sistema' }),
    ).toBeDisabled();
  });

  it('shows why the saving was refused', () => {
    setup({ isDirty: true, error: 'Escolher o que o sistema notifica é do administrador.' });

    expect(screen.getByRole('alert')).toHaveTextContent('é do administrador');
  });
});
