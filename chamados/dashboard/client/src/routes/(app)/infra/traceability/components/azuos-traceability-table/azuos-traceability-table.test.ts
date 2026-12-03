import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { traceabilityGraphFixture } from '$lib/utils/traceability.fixture.test-support';
import {
  buildTraceabilityItems,
  traceabilityItemsSummaryText,
} from '$lib/utils/traceability-map.util';
import TraceabilityTable from './azuos-traceability-table.svelte';

describe('AzuosTraceabilityTable', () => {
  // feliz
  it('renders linked items with types, connections, statuses, links and opens on row action', async () => {
    const graph = traceabilityGraphFixture();
    const items = buildTraceabilityItems(graph, new URLSearchParams('focus=department&id=3'));
    const onOpen = vi.fn();

    render(TraceabilityTable, {
      props: {
        data: { items, summaryText: traceabilityItemsSummaryText(items) },
        actions: { onOpen },
      },
    });

    expect(screen.getByRole('table', { name: 'Lista de rastreabilidade' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Chamado: CH-0009' })).toHaveAttribute(
      'href',
      '?focus=department&id=3&ticket=9',
    );
    expect(screen.getByRole('link', { name: 'Pessoa: Ana Souza' })).toHaveAttribute(
      'href',
      '?focus=person&id=ana',
    );
    expect(screen.getByText('De antes')).toBeInTheDocument();
    expect(screen.getAllByText('Em aberto').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('7 itens')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Abrir chamado CH-0009' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'ticket:9' }));
  });

  // triste
  it('renders without link or open button when an item has no navigable href', () => {
    const items = [
      {
        id: 'disposal:unknown',
        kind: 'disposal' as const,
        kindLabel: 'Descarte',
        category: 'disposal' as const,
        label: 'Cabo avariado',
        sublabel: null,
        connectedTo: [],
        relations: [],
        linkCount: 0,
        isPending: false,
        isPast: false,
        avatarUrl: null,
        personId: null,
        href: null,
      },
    ];

    render(TraceabilityTable, {
      props: {
        data: { items, summaryText: '1 descarte' },
        actions: { onOpen: vi.fn() },
      },
    });

    expect(screen.getByText('Cabo avariado')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Cabo avariado/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cabo avariado/ })).not.toBeInTheDocument();
  });
});
