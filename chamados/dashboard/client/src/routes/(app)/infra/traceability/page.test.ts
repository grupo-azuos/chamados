import { screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { goto } from '$app/navigation';
import { page } from '$app/state';
import { ApiError } from '$lib/api/http-client';
import { traceabilityGraphFixture } from '$lib/utils/traceability.fixture.test-support';
import Page from './+page.svelte';
import { renderPage, visiting } from '../../../route-page.test-support';

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  if (typeof DOMMatrixReadOnly === 'undefined') {
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        m22 = 1;
      },
    );
  }
});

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

  // feliz
  it('switches between Map, List and Clusters views on the route while keeping filters and navigation', async () => {
    localStorage.clear();
    vi.mocked(apiRequest).mockImplementation(async (path: string) => {
      if (path === '/traceability') return traceabilityGraphFixture();
      if (path === '/computers') return { items: [], total: 0, page: 1, pageSize: 200 };
      if (path === '/departments/catalog')
        return { rh: [], rhOptions: [{ value: '3', label: 'Fiscal' }], local: [], isRhAvailable: true };
      return [];
    });

    visiting({});
    setUrl('?focus=department&id=3');
    renderPage(Page as never);
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    expect(
      await screen.findByRole('region', { name: 'Mapa de rastreabilidade' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ver em lista' }));
    expect(screen.getByRole('table', { name: 'Lista de rastreabilidade' })).toBeInTheDocument();
    /* Abre recolhida por padrão: clicar no botão da máquina revela seus vínculos. */
    expect(screen.queryByRole('link', { name: 'Chamado: CH-0009' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Expandir vínculos de PC-FISCAL-01' }));
    expect(screen.getByRole('link', { name: 'Peça: Monitor 24"' })).toBeInTheDocument();

    /* Filtro de categoria auto-expande as máquinas-ponte e exibe apenas o vínculo correspondente. */
    await user.click(screen.getByRole('button', { name: /Chamados 1/i }));
    expect(screen.getByRole('link', { name: 'Chamado: CH-0009' })).toHaveAttribute(
      'href',
      '?focus=department&id=3&ticket=9',
    );
    expect(screen.queryByRole('link', { name: 'Peça: Monitor 24"' })).not.toBeInTheDocument();
    expect(screen.queryByText('PC-FISCAL-02')).not.toBeInTheDocument();

    /* Alterna para Clusters mantendo o filtro de Chamados ativo e navega ao clicar no vínculo. */
    await user.click(screen.getByRole('button', { name: 'Ver em clusters' }));
    expect(
      screen.getByRole('region', { name: 'Clusters de rastreabilidade' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'PC-FISCAL-01' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Chamado: CH-0009' }));
    expect(goto).toHaveBeenCalledWith('?focus=department&id=3&ticket=9', {
      noScroll: true,
      keepFocus: true,
    });

    /* Retorna ao Mapa com 1 clique. */
    await user.click(screen.getByRole('button', { name: 'Ver em mapa' }));
    expect(screen.getByRole('region', { name: 'Mapa de rastreabilidade' })).toBeInTheDocument();
  });

  // triste
  it('shows the empty filtered state in List and Clusters when a selected category has zero items', async () => {
    localStorage.clear();
    vi.mocked(apiRequest).mockImplementation(async (path: string) => {
      if (path === '/traceability') return traceabilityGraphFixture();
      if (path === '/computers') return { items: [], total: 0, page: 1, pageSize: 200 };
      if (path === '/departments/catalog')
        return { rh: [], rhOptions: [{ value: '3', label: 'Fiscal' }], local: [], isRhAvailable: true };
      return [];
    });

    visiting({});
    setUrl('?focus=department&id=3');
    renderPage(Page as never);
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    expect(
      await screen.findByRole('region', { name: 'Mapa de rastreabilidade' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver em clusters' }));
    await user.click(screen.getByRole('button', { name: /Descarte 0/i }));
    expect(screen.getByText('Nenhum item deste tipo')).toBeInTheDocument();
  });
});
