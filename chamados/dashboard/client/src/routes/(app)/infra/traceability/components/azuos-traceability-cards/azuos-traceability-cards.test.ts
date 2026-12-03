import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { traceabilityGraphFixture } from '$lib/utils/traceability.fixture.test-support';
import {
  buildTraceabilityItems,
  traceabilityItemsSummaryText,
} from '$lib/utils/traceability-map.util';
import TraceabilityCards from './azuos-traceability-cards.svelte';

describe('AzuosTraceabilityCards', () => {
  // feliz
  it('renders linked items as canonical content cards and opens them on click', async () => {
    const graph = traceabilityGraphFixture();
    const items = buildTraceabilityItems(graph, new URLSearchParams('focus=department&id=3'));
    const onOpen = vi.fn();

    render(TraceabilityCards, {
      props: {
        data: { items, summaryText: traceabilityItemsSummaryText(items) },
        actions: { onOpen },
      },
    });

    expect(screen.getByRole('region', { name: 'Cards de rastreabilidade' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'PC-FISCAL-01' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Monitor 24"' })).toBeInTheDocument();
    expect(screen.getByText('7 itens')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Chamado: CH-0009' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'ticket:9' }));

    await userEvent.click(screen.getByRole('button', { name: 'Pessoa: Ana Souza' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'person:ana' }));
  });

  // triste
  it('renders a non-clickable card when an item has no href', () => {
    const items = [
      {
        id: 'disposal:unknown',
        kind: 'disposal' as const,
        kindLabel: 'Descarte',
        category: 'disposal' as const,
        label: 'Mouse sem registro',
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

    render(TraceabilityCards, {
      props: {
        data: { items, summaryText: '1 descarte' },
        actions: { onOpen: vi.fn() },
      },
    });

    expect(screen.getByText('Mouse sem registro')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Descarte: Mouse sem registro' }),
    ).not.toBeInTheDocument();
  });
});
