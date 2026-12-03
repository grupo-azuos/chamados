import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { traceabilityGraphFixture } from '$lib/utils/traceability.fixture.test-support';
import TraceabilityMap from './azuos-traceability-map.svelte';

/* O Svelte Flow mede a área com `ResizeObserver` e o MiniMap usa `DOMMatrixReadOnly`. */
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

function setup(
  over: Partial<{
    id: string;
    viewMode: 'table' | 'cards' | 'map';
    graph: ReturnType<typeof traceabilityGraphFixture> | null;
    error: string | null;
  }> = {},
) {
  const actions = {
    onFocusChange: vi.fn(),
    onOpenPicker: vi.fn(),
    onViewModeChange: vi.fn(),
    onNavigate: vi.fn(),
  };
  render(TraceabilityMap, {
    props: {
      data: {
        focus: 'department',
        id: over.id ?? '3',
        viewMode: over.viewMode,
        choiceLabel: 'Fiscal',
        params: 'focus=department&id=3',
        graph: over.graph === undefined ? traceabilityGraphFixture() : over.graph,
      },
      state: { error: over.error ?? null },
      actions,
    },
  });
  return actions;
}

describe('AzuosTraceabilityMap', () => {
  // feliz
  it('switches the starting point and draws the map', async () => {
    const actions = setup();

    expect(screen.getByRole('region', { name: 'Mapa de rastreabilidade' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fiscal' }));
    expect(actions.onOpenPicker).toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Chamado: CH-0009' })).toHaveAttribute(
      'href',
      '?focus=department&id=3&ticket=9',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Pessoa' }));
    expect(actions.onFocusChange).toHaveBeenCalledWith('person');
  });

  // feliz
  it('shows category filter chips with counts and filters visible nodes on click', async () => {
    setup();

    expect(screen.getByRole('link', { name: 'Chamado: CH-0009' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Peça: Monitor 24"' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Estoque 1/i }));

    expect(screen.getByRole('link', { name: 'Peça: Monitor 24"' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Chamado: CH-0009' })).not.toBeInTheDocument();
  });

  // feliz
  it('exposes the standardized map controls (zoom, fit, summary and one-click fullscreen)', async () => {
    setup();

    const region = screen.getByRole('region', { name: 'Mapa de rastreabilidade' });
    expect(within(region).getByRole('button', { name: 'Aproximar' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Afastar' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Ver tudo' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Enquadrar' })).toBeInTheDocument();
    expect(
      within(region).getByText('2 máquinas · 1 chamado · 1 item de estoque · 1 tarefa'),
    ).toBeInTheDocument();

    await userEvent.click(within(region).getByRole('button', { name: 'Tela cheia' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rastreabilidade' });
    expect(within(dialog).getByRole('button', { name: 'Fiscal' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Sair da tela cheia' })).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Sair da tela cheia' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Rastreabilidade' })).not.toBeInTheDocument();
    });
  });

  // feliz
  it('shows an explicit notice when tickets were truncated at the display limit', () => {
    setup({ graph: { ...traceabilityGraphFixture(), hasMoreTickets: true } });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Mostrando os chamados mais recentes (abertos primeiro).',
    );
  });

  // triste
  it('asks for a choice, says when nothing is linked, when a filter has no items, and when the map failed', async () => {
    setup({ id: '', graph: null });
    expect(screen.getByText('Escolha o ponto de partida')).toBeInTheDocument();
    document.body.innerHTML = '';
    setup({ graph: { focusId: 'department:3', nodes: [], edges: [] } });
    expect(screen.getByText('Nada ligado a esta escolha')).toBeInTheDocument();
    document.body.innerHTML = '';
    setup();
    await userEvent.click(screen.getByRole('button', { name: /Descarte 0/i }));
    expect(screen.getByText('Nenhum item deste tipo')).toBeInTheDocument();
    document.body.innerHTML = '';
    setup({ error: 'Sem conexão' });
    expect(screen.getByText('Sem conexão')).toBeInTheDocument();
  });

  // triste
  it('hides the view mode toggle when no alternative table or card views are composed', () => {
    setup();

    expect(
      screen.queryByRole('group', { name: 'Modo de visualização da rastreabilidade' }),
    ).not.toBeInTheDocument();
  });
});
