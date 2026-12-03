import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { traceabilityGraphFixture } from '$lib/utils/traceability.fixture.test-support';
import {
  buildTraceabilityItems,
  buildTraceabilityTree,
  type TraceabilityTreeRow,
  traceabilityItemsSummaryText,
} from '$lib/utils/traceability-map.util';
import TraceabilityTable from './azuos-traceability-table.svelte';

describe('AzuosTraceabilityTable', () => {
  // feliz
  it('starts collapsed by default, expands linked children with relations, supports expand/collapse all and opens items', async () => {
    const graph = traceabilityGraphFixture();
    const params = new URLSearchParams('focus=department&id=3');
    const items = buildTraceabilityItems(graph, params);
    const rows = buildTraceabilityTree(graph, params);
    const onOpen = vi.fn();

    render(TraceabilityTable, {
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

    expect(screen.getByRole('table', { name: 'Lista de rastreabilidade' })).toBeInTheDocument();
    expect(screen.getByText('PC-FISCAL-01')).toBeInTheDocument();
    expect(screen.getByText('PC-FISCAL-02')).toBeInTheDocument();
    expect(screen.getByText('departamento · 5 vínculos')).toBeInTheDocument();
    expect(screen.getByText('departamento · Sem vínculos')).toBeInTheDocument();
    expect(screen.getByText('7 itens')).toBeInTheDocument();

    /* Começa recolhida por padrão: filhos não aparecem antes de expandir. */
    expect(screen.queryByRole('link', { name: 'Chamado: CH-0009' })).not.toBeInTheDocument();

    /* Expande a máquina e mostra os vínculos com cada relação. */
    await userEvent.click(screen.getByRole('button', { name: 'Expandir vínculos de PC-FISCAL-01' }));
    expect(screen.getByRole('link', { name: 'Chamado: CH-0009' })).toHaveAttribute(
      'href',
      '?focus=department&id=3&ticket=9',
    );
    expect(screen.getByRole('link', { name: 'Pessoa: Ana Souza' })).toHaveAttribute(
      'href',
      '?focus=person&id=ana',
    );
    expect(screen.getByText('responsável')).toBeInTheDocument();
    expect(screen.getByText('teve')).toBeInTheDocument();
    expect(screen.getByText('2 un.')).toBeInTheDocument();
    expect(screen.getByText('De antes')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Abrir chamado CH-0009' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'ticket:9' }));

    /* Botão global recolhe e reexpande tudo. */
    await userEvent.click(screen.getByRole('button', { name: 'Recolher tudo' }));
    expect(screen.queryByRole('link', { name: 'Chamado: CH-0009' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Expandir tudo' }));
    expect(screen.getByRole('link', { name: 'Chamado: CH-0009' })).toBeInTheDocument();
  });

  // feliz
  it('auto-expands rows when filters are active while still allowing manual collapse', async () => {
    const graph = traceabilityGraphFixture();
    const params = new URLSearchParams('focus=department&id=3');
    const items = buildTraceabilityItems(graph, params, ['ticket']);
    const rows = buildTraceabilityTree(graph, params, ['ticket']);

    render(TraceabilityTable, {
      props: {
        data: {
          rows,
          totalCount: items.length,
          summaryText: traceabilityItemsSummaryText(items),
          resetKey: 'department:3:ticket',
        },
        state: { isAutoExpanded: true },
        actions: { onOpen: vi.fn() },
      },
    });

    expect(screen.getByRole('link', { name: 'Chamado: CH-0009' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Recolher vínculos de PC-FISCAL-01' }));
    expect(screen.queryByRole('link', { name: 'Chamado: CH-0009' })).not.toBeInTheDocument();
  });

  // triste
  it('renders without link or open button when a child has no navigable href and opens leaf items directly', async () => {
    const onOpen = vi.fn();
    const rows: TraceabilityTreeRow[] = [
      {
        id: 'computer:2',
        rowKind: 'item',
        item: {
          id: 'computer:2',
          kind: 'computer',
          kindLabel: 'Computador',
          category: 'computer',
          label: 'PC-ISOLADO',
          sublabel: null,
          connectedTo: ['Fiscal'],
          relations: ['departamento'],
          linkCount: 1,
          isPending: false,
          isPast: false,
          avatarUrl: null,
          personId: null,
          href: '?focus=department&id=3&computer=2',
        },
        label: 'PC-ISOLADO',
        sublabel: null,
        kind: 'computer',
        kindLabel: 'Computador',
        relationLabel: 'departamento',
        isPending: false,
        isPast: false,
        children: [],
      },
      {
        id: 'group:direct:disposal',
        rowKind: 'group',
        item: null,
        label: 'Descarte direto',
        sublabel: 'Sem computador vinculado',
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
          },
        ],
      },
    ];

    render(TraceabilityTable, {
      props: {
        data: { rows, summaryText: '1 máquina · 1 descarte' },
        state: { isAutoExpanded: true },
        actions: { onOpen },
      },
    });

    expect(screen.getByText('Cabo avariado')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Cabo avariado/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cabo avariado/ })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Expandir vínculos de PC-ISOLADO/ }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Abrir computador PC-ISOLADO' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'computer:2' }));
  });
});
