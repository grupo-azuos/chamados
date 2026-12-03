import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { traceabilityGraphFixture } from '$lib/utils/traceability.fixture.test-support';
import {
  buildTraceabilityItems,
  buildTraceabilityTree,
  type TraceabilityTreeRow,
  traceabilityItemsSummaryText,
} from '$lib/utils/traceability-map.util';
import TraceabilityClusters from './azuos-traceability-clusters.svelte';

describe('AzuosTraceabilityClusters', () => {
  // feliz
  it('renders one cluster card per linkage with nested relations and opens both child and cluster records', async () => {
    const graph = traceabilityGraphFixture();
    const params = new URLSearchParams('focus=department&id=3');
    const items = buildTraceabilityItems(graph, params);
    const rows = buildTraceabilityTree(graph, params);
    const onOpen = vi.fn();

    render(TraceabilityClusters, {
      props: {
        data: {
          rows,
          totalCount: items.length,
          summaryText: traceabilityItemsSummaryText(items),
          resetKey: 'department:3:',
        },
        actions: { onOpen },
      },
    });

    const region = screen.getByRole('region', { name: 'Clusters de rastreabilidade' });
    expect(within(region).getByRole('heading', { name: 'PC-FISCAL-01' })).toBeInTheDocument();
    expect(within(region).getByRole('heading', { name: 'PC-FISCAL-02' })).toBeInTheDocument();
    expect(within(region).getByText('5 vínculos')).toBeInTheDocument();
    expect(within(region).getByText('Sem vínculos')).toBeInTheDocument();
    expect(within(region).getByText('Nenhum item vinculado neste recorte.')).toBeInTheDocument();
    expect(screen.getByText('7 itens')).toBeInTheDocument();

    await userEvent.click(within(region).getByRole('button', { name: 'Chamado: CH-0009' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'ticket:9' }));

    await userEvent.click(within(region).getByRole('button', { name: 'Abrir computador PC-FISCAL-01' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'computer:1' }));
  });

  // feliz
  it('caps preview items at five, expands the full cluster screen, filters locally and opens a child', async () => {
    const onOpen = vi.fn();
    const rows: TraceabilityTreeRow[] = [
      {
        id: 'group:direct:ticket',
        rowKind: 'group',
        item: null,
        label: 'Chamados diretos',
        sublabel: 'Sem computador vinculado',
        kind: 'ticket',
        kindLabel: 'Chamado',
        relationLabel: 'vínculo direto',
        isPending: true,
        isPast: false,
        children: Array.from({ length: 7 }, (_, index) => ({
          key: `group:direct:ticket->ticket:${index + 1}`,
          relationLabel: 'chamado',
          isPastEdge: false,
          isPendingEdge: index === 0,
          item: {
            id: `ticket:${index + 1}`,
            kind: 'ticket',
            kindLabel: 'Chamado',
            category: 'ticket',
            label: `CH-00${index + 10}`,
            sublabel: index === 6 ? 'Troca de impressora fiscal' : `Atendimento ${index + 1}`,
            connectedTo: ['Fiscal'],
            relations: ['chamado'],
            linkCount: 1,
            isPending: index === 0,
            isPast: false,
            avatarUrl: null,
            personId: null,
            href: `?focus=department&id=3&ticket=${index + 1}`,
          },
        })),
      },
    ];

    render(TraceabilityClusters, {
      props: {
        data: { rows, totalCount: 7, summaryText: '7 chamados' },
        actions: { onOpen },
      },
    });

    expect(screen.getByText('Mostrando 5 de 7 vínculos')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chamado: CH-0016' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Expandir cluster (+2)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Chamados diretos' });
    expect(within(dialog).getByText('Vínculos (7 de 7)')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Chamado: CH-0016' })).toBeInTheDocument();

    /* Filtro local por situação e busca dentro do cluster expandido. */
    await userEvent.click(within(dialog).getByRole('button', { name: 'Em aberto' }));
    expect(within(dialog).getByText('Vínculos (1 de 7)')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Todos' }));

    await userEvent.type(within(dialog).getByLabelText('Filtrar vínculos'), 'impressora');
    expect(within(dialog).getByText('Vínculos (1 de 7)')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Chamado: CH-0016' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'ticket:7' }));
  });

  // triste
  it('renders non-navigable items without button and reports empty search results in expanded cluster', async () => {
    const rows: TraceabilityTreeRow[] = [
      {
        id: 'group:direct:disposal',
        rowKind: 'group',
        item: null,
        label: 'Descarte direto',
        sublabel: 'Ligados ao ponto de partida',
        kind: 'disposal',
        kindLabel: 'Descarte',
        relationLabel: 'vínculo direto',
        isPending: false,
        isPast: false,
        children: [
          {
            key: 'group:direct:disposal->disposal:unknown',
            relationLabel: 'descarte',
            isPastEdge: false,
            isPendingEdge: false,
            item: {
              id: 'disposal:unknown',
              kind: 'disposal',
              kindLabel: 'Descarte',
              category: 'disposal',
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
          },
        ],
      },
    ];

    render(TraceabilityClusters, {
      props: {
        data: { rows, summaryText: '1 descarte' },
        actions: { onOpen: vi.fn() },
      },
    });

    expect(screen.getByText('Mouse sem registro')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Descarte: Mouse sem registro' }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Expandir cluster' }));
    const dialog = await screen.findByRole('dialog', { name: 'Descarte direto' });
    await userEvent.type(within(dialog).getByLabelText('Filtrar vínculos'), 'inexistente');
    expect(within(dialog).getByText('Nenhum vínculo encontrado com este filtro.')).toBeInTheDocument();
  });
});
