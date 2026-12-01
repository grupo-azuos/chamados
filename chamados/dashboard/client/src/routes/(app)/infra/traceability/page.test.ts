import { screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { page } from '$app/state';
import { ApiError } from '$lib/api/http-client';
import Page from './+page.svelte';
import { renderPage, visiting } from '../../../route-page.test-support';

vi.mock('$lib/api/http-client', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  return {
    ...original,
    apiRequest: vi.fn(),
  };
});

const { apiRequest } = await import('$lib/api/http-client');

function setUrl(search: string) {
  (page as unknown as { url: URL }).url = new URL(`http://localhost/infra/traceability${search}`);
}

describe('infra/traceability route person picker', () => {
  // feliz
  it('immediately shows all admin-console users without a PC-responsibles filter', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path: string) => {
      if (path === '/traceability/people') {
        return [
          { id: 'u-1', name: 'Ana Paula', avatarUrl: null, computers: 1 },
          { id: 'u-2', name: 'Carlos Silva', avatarUrl: null, computers: 1 },
          { id: 'u-3', name: 'Maria Oliveira', avatarUrl: null, computers: 0 },
        ];
      }
      if (path === '/computers') return { items: [], total: 0, page: 1, pageSize: 200 };
      if (path === '/departments/catalog')
        return { rh: [], rhOptions: [], local: [], isRhAvailable: true };
      return [];
    });

    visiting({});
    setUrl('?focus=person');
    renderPage(Page as never);
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    await user.click(screen.getByRole('button', { name: 'Escolher a pessoa' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Ana Paula')).toBeInTheDocument();
    expect(await within(dialog).findByText('Maria Oliveira')).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: 'Responsáveis por PC' }),
    ).not.toBeInTheDocument();
  });

  // triste
  it('shows the error message when the admin-console people list fails to load', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path: string) => {
      if (path === '/traceability/people') {
        throw new ApiError(503, 'Não consegui ler as pessoas no admin-console.');
      }
      if (path === '/computers') return { items: [], total: 0, page: 1, pageSize: 200 };
      if (path === '/departments/catalog')
        return { rh: [], rhOptions: [], local: [], isRhAvailable: true };
      return [];
    });

    visiting({});
    setUrl('?focus=person');
    renderPage(Page as never);
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    await user.click(screen.getByRole('button', { name: 'Escolher a pessoa' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText('Não consegui ler as pessoas no admin-console.'),
    ).toBeInTheDocument();
  });
});
