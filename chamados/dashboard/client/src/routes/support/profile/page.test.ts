import { describe, expect, it, vi } from 'vitest';

import Page from './+page.svelte';
import { ADMIN, renderPage, visiting } from '../../route-page.test-support';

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

describe('a rota support/profile', () => {
  // feliz
  it('mounts the screen and titles the tab', async () => {
    visiting({});

    const { container } = renderPage(Page as never);

    expect(container).toBeTruthy();
    await vi.waitFor(
      () => expect(document.title).toContain('Meu perfil — Central de Chamados TI'),
      { timeout: 4_000 },
    );
  });

  // triste
  /* A ficha vem da sessão, não da API: mesmo com o servidor fora, a pessoa se vê. */
  it('shows the record of the signed-in person even with the API down', async () => {
    visiting({});

    renderPage(Page as never);

    await vi.waitFor(() => expect(document.body.textContent).toContain(ADMIN.name), {
      timeout: 4_000,
    });
  });
});

const { apiRequest } = await import('$lib/api/http-client');
const { screen } = await import('@testing-library/svelte');
const { page } = await import('$app/state');

/* Uma notificação inventada, do andamento de um chamado de quem pede. */
const CLOSED = {
  id: '0196f3e8-0000-7000-8000-00000000a001',
  topic: 'ticket.closed',
  severity: 'info',
  title: 'Chamado CH-0042 concluído',
  body: 'Ana Lima: troquei o rolete da impressora.',
  action: { label: 'Acompanhar o chamado', to: '/support/tickets' },
  createdAt: new Date().toISOString(),
  readAt: null,
};

describe('the notifications of whoever asks, in the Central profile', () => {
  // feliz
  it('shows the latest notifications and opens the whole list when the bell asked', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path: string) =>
      path === '/notifications' ? { items: [CLOSED], total: 1, page: 1, pageSize: 20 } : [],
    );
    (page as { url: URL }).url = new URL('http://localhost/support/profile?notifications=all');
    visiting({});

    renderPage(Page as never);

    expect(await screen.findByRole('link', { name: 'Notificações' })).toBeInTheDocument();
    expect(await screen.findByText('Todas as notificações')).toBeInTheDocument();
    (page as { url: URL }).url = new URL('http://localhost/');
  });

  // triste
  it('shows no notification yet when the history cannot be read', async () => {
    vi.mocked(apiRequest).mockRejectedValue(new Error('offline'));
    visiting({});

    renderPage(Page as never);

    expect(await screen.findByText('Nenhuma notificação ainda')).toBeInTheDocument();
  });
});
