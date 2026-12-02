import { describe, expect, it, vi } from 'vitest';

import Page from './+page.svelte';
import { expectOutageShown, renderPage, visiting } from '../../route-page.test-support';

/* Só o `apiRequest` é fingido: `ApiError` e `readError` continuam reais. */
vi.mock('$lib/api/http-client', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const ApiError = original.ApiError as new (status: number, message: string) => Error;
  const outage = () => Promise.reject(new ApiError(503, 'Serviço fora do ar.'));

  return {
    ...original,
    apiRequest: vi.fn(outage),
    apiDownload: vi.fn(outage),
    uploadFile: vi.fn(outage),
  };
});

const EMPTY_NOTIFICATION_PAGE = { items: [], total: 0, page: 1, pageSize: 5 };

describe('a rota profile', () => {
  // feliz
  it('mounts the screen and titles the tab', async () => {
    visiting({});

    const { container } = renderPage(Page as never);

    expect(container).toBeTruthy();
    await vi.waitFor(() => expect(document.title).toContain('Meu perfil'), { timeout: 4_000 });
  });

  // triste
  it('shows what the server answered when the API is down', async () => {
    visiting({});

    renderPage(Page as never);

    await expectOutageShown();
  });
});

const { apiRequest } = await import('$lib/api/http-client');
const { screen, waitFor, within } = await import('@testing-library/svelte');
const { default: userEvent } = await import('@testing-library/user-event');

const connection = {
  isConfigured: true,
  canLink: true,
  state: 'disconnected',
  qr: null,
  phone: null,
  sentToday: 0,
  dailyLimit: 100,
};

describe('the profile route of someone who administers everything', () => {
  // feliz
  it('shows WhatsApp and the team, and opens the grant-module form', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path: string) => {
      if (path === '/integrations/whatsapp/status') return connection;
      if (path === '/integrations/whatsapp/templates') return [];
      /* O histórico de notificações do perfil pede uma página, não uma lista. */
      if (path === '/notifications') return EMPTY_NOTIFICATION_PAGE;
      return [];
    });
    visiting({});
    renderPage(Page as never);
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    expect(await screen.findByRole('link', { name: 'WhatsApp' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Equipe' })).toBeInTheDocument();
    await user.click(
      (
        await screen.findAllByRole('button', { name: /Liberar o primeiro módulo|Liberar módulo/ })
      )[0]!,
    );
    const form = await screen.findByRole('dialog');
    expect(form).toHaveTextContent('Liberar módulos');
    await user.click(within(form).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    /* Vincular o WhatsApp abre a janela de avisos; os textos do bot, a dos modelos. */
    await user.click(screen.getByRole('button', { name: /Vincular/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Textos do bot' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});

const { ADMIN } = await import('../../route-page.test-support');

describe('the profile route of someone who administers one module only', () => {
  // triste
  it('offers neither the bot texts nor the team, but shows the modules and WhatsApp', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path: string) => {
      if (path === '/integrations/whatsapp/status')
        return { ...connection, state: 'connected', phone: '5562988887777' };
      /* O histórico de notificações do perfil pede uma página, não uma lista. */
      if (path === '/notifications') return EMPTY_NOTIFICATION_PAGE;
      return [];
    });
    const admin = { ...ADMIN, role: 'admin' as const };
    visiting({}, admin as never);
    renderPage(Page as never, { data: { user: admin } });
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    expect(await screen.findByRole('link', { name: 'WhatsApp' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Equipe' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Textos do bot' })).not.toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'Desvincular' }));
    const question = await screen.findByRole('dialog');
    expect(question).toHaveTextContent('Desvincular seu WhatsApp?');
    await user.click(within(question).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('the profile route without a session', () => {
  // triste
  it('mounts the screen even without a user in the session', async () => {
    visiting({}, undefined);

    const { container } = renderPage(Page as never, { data: { user: undefined } });

    expect(container).toBeTruthy();
    await vi.waitFor(() => expect(document.title).toContain('Meu perfil'), { timeout: 4_000 });
  });
});

describe('the profile route and what the system notifies', () => {
  // feliz
  it('gives the administrator the "O que notificar" section, with the subjects of the catalog', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path: string) => {
      if (path === '/notifications/settings')
        return { items: [{ topic: 'ticket.opened', isEnabled: true, severity: 'important' }] };
      if (path === '/integrations/whatsapp/status') return connection;
      /* O histórico de notificações do perfil pede uma página, não uma lista. */
      if (path === '/notifications') return EMPTY_NOTIFICATION_PAGE;
      return [];
    });
    const admin = { ...ADMIN, role: 'admin' as const };
    visiting({}, admin as never);
    renderPage(Page as never, { data: { user: admin } });

    expect(await screen.findByRole('link', { name: 'O que notificar' })).toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: /Chamado aberto/ })).toBeChecked();
  });

  // triste
  it('shows no such section to a manager, and does not even ask the server', async () => {
    vi.mocked(apiRequest).mockClear();
    vi.mocked(apiRequest).mockImplementation(async (path: string) =>
      path === '/integrations/whatsapp/status' ? connection : [],
    );
    const manager = { ...ADMIN, role: 'manager' as const };
    visiting({}, manager as never);
    renderPage(Page as never, { data: { user: manager } });

    expect(await screen.findByRole('link', { name: 'WhatsApp' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'O que notificar' })).not.toBeInTheDocument();
    expect(
      vi.mocked(apiRequest).mock.calls.some(([path]) => path === '/notifications/settings'),
    ).toBe(false);
  });
});
