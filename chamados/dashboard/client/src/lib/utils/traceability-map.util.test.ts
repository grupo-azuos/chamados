import { type TraceabilityGraph } from '@template/shared/schemas/traceability.schema';
import { describe, expect, it } from 'vitest';

import {
  buildTraceabilityItems,
  buildTraceabilityMap,
  buildTraceabilityTree,
  filterTraceabilityGraph,
  openRecordOf,
  traceabilityCategoryCounts,
  traceabilityHref,
  traceabilityItemsSummaryText,
  traceabilitySummaryText,
  withoutOpenRecord,
} from './traceability-map.util';

const node = (
  id: string,
  kind: TraceabilityGraph['nodes'][number]['kind'],
  label: string,
  flags = {},
) => ({
  id,
  kind,
  label,
  sublabel: null,
  isPast: false,
  isPending: false,
  avatarUrl: null,
  recordId: Number(id.split(':')[1]) || null,
  ...flags,
});
const edge = (source: string, target: string, flags = {}) => ({
  id: `${source}->${target}`,
  source,
  target,
  label: null,
  isPast: false,
  isPending: false,
  ...flags,
});

const GRAPH: TraceabilityGraph = {
  focusId: 'department:3',
  nodes: [
    node('department:3', 'department', 'Fiscal'),
    node('person:ana', 'person', 'Ana Souza'),
    node('person:bia', 'person', 'Bia Lima', { isPast: true }),
    node('computer:1', 'computer', 'PC-FISCAL-01'),
    node('computer:2', 'computer', 'PC-FISCAL-02'),
    node('ticket:9', 'ticket', 'CH-0009', { isPending: true }),
    node('part:4', 'part', 'Monitor 24"'),
  ],
  edges: [
    edge('department:3', 'computer:1'),
    edge('department:3', 'computer:2'),
    edge('person:ana', 'computer:1'),
    edge('person:bia', 'computer:1', { isPast: true }),
    edge('computer:1', 'ticket:9', { isPending: true }),
    edge('computer:1', 'part:4'),
  ],
};

describe('traceability map', () => {
  // feliz
  it('puts each computer in an island with what passed through it, and the people beside', () => {
    const map = buildTraceabilityMap(GRAPH);

    expect(map.nodes.filter((item) => item.type === 'island').map((item) => item.id)).toEqual([
      'island:computer:1',
      'island:computer:2',
    ]);
    expect(map.nodes.find((item) => item.id === 'ticket:9')).toMatchObject({
      parentId: 'island:computer:1',
    });
    expect(map.nodes.find((item) => item.id === 'person:ana')?.parentId).toBeUndefined();
    expect(map.edges.find((item) => item.id === 'computer:1->ticket:9')).toMatchObject({
      animated: true,
    });
    expect(map.edges.find((item) => item.id === 'person:bia->computer:1')?.style).toContain(
      'opacity',
    );
  });

  // triste
  it('drops a line to a box that is not on the map, and a part has no screen to open', () => {
    const map = buildTraceabilityMap({
      ...GRAPH,
      edges: [...GRAPH.edges, edge('computer:1', 'gone:1')],
    });

    expect(map.edges.some((item) => item.target === 'gone:1')).toBe(false);
    expect(traceabilityHref(node('department:x', 'department', 'Nada'))).toBe(
      '?focus=department&id=x',
    );
    expect(openRecordOf(new URLSearchParams('ticket=abc'))).toBeNull();
    expect(buildTraceabilityMap({ focusId: 'person:x', nodes: [], edges: [] })).toEqual({
      nodes: [],
      edges: [],
    });
  });

  // feliz
  it('opens each box over the map, keeping where the map starts; people and departments restart it', () => {
    const here = new URLSearchParams('focus=computer&id=1&task=5');

    expect(traceabilityHref(node('ticket:9', 'ticket', 'CH-0009'), here)).toBe(
      '?focus=computer&id=1&ticket=9',
    );
    expect(traceabilityHref(node('part:4', 'part', 'Monitor'), here)).toBe(
      '?focus=computer&id=1&part=4',
    );
    expect(traceabilityHref(node('person:ana', 'person', 'Ana'), here)).toBe(
      '?focus=person&id=ana',
    );
    expect(openRecordOf(here)).toEqual({ kind: 'task', id: 5 });
    expect(withoutOpenRecord(here).toString()).toBe('focus=computer&id=1');
  });

  // triste
  it('a machine with nothing passed through it gets a narrow island, and side lines are curves', () => {
    const map = buildTraceabilityMap(GRAPH);
    const islands = map.nodes.filter((item) => item.type === 'island');

    expect(islands[1]!.width).toBeLessThan(islands[0]!.width!);
    expect(map.edges.find((item) => item.id === 'person:ana->computer:1')?.type).toBe('default');
    expect(map.edges.find((item) => item.id === 'computer:1->ticket:9')?.type).toBe('smoothstep');
  });

  // feliz
  it('groups direct person links into category islands when there is no computer in the graph', () => {
    const personGraph: TraceabilityGraph = {
      focusId: 'person:ana',
      nodes: [
        node('person:ana', 'person', 'Ana Souza'),
        node('ticket:10', 'ticket', 'CH-0010', { isPending: true }),
        node('part:4', 'part', 'Mouse USB'),
        node('inventory:8', 'inventory', 'Cadeira'),
        node('disposal:part:9', 'disposal', 'Teclado USB', { recordId: null }),
        node('task:3', 'task', 'Revisar acesso', { isPending: true }),
      ],
      edges: [
        edge('person:ana', 'ticket:10', { label: 'solicitou', isPending: true }),
        edge('person:ana', 'part:4', { label: '1 un.' }),
        edge('person:ana', 'inventory:8', { label: 'patrimônio' }),
        edge('person:ana', 'disposal:part:9', { label: 'descarte' }),
        edge('person:ana', 'task:3', { label: 'responsável', isPending: true }),
      ],
    };

    const map = buildTraceabilityMap(personGraph, new URLSearchParams('focus=person&id=ana'));

    expect(map.nodes.filter((item) => item.type === 'island').map((item) => item.id)).toEqual([
      'island:direct:ticket',
      'island:direct:stock',
      'island:direct:disposal',
      'island:direct:task',
    ]);
    expect(map.nodes.find((item) => item.id === 'inventory:8')).toMatchObject({
      parentId: 'island:direct:stock',
    });
    expect(map.edges.map((item) => item.id)).toEqual([
      'person:ana->island:direct:ticket',
      'person:ana->island:direct:stock',
      'person:ana->island:direct:disposal',
      'person:ana->island:direct:task',
    ]);
    expect(map.edges.find((item) => item.id === 'person:ana->island:direct:stock')).toMatchObject({
      label: '2 itens',
      sourceHandle: 'right',
      targetHandle: 'left',
    });
    expect(
      traceabilityHref(
        node('disposal:part:9', 'disposal', 'Teclado USB', { recordId: null }),
        new URLSearchParams('focus=person&id=ana'),
      ),
    ).toBe('?focus=person&id=ana&disposal=part%3A9');
    expect(
      traceabilityHref(
        node('disposal:ticket-stock:2', 'disposal', 'Fonte', { recordId: 10 }),
        new URLSearchParams('focus=person&id=ana'),
      ),
    ).toBe('?focus=person&id=ana&ticket=10');
    expect(
      traceabilityHref(
        node('inventory:8', 'inventory', 'Cadeira'),
        new URLSearchParams('focus=person&id=ana'),
      ),
    ).toBe('?focus=person&id=ana&inventory=8');
    expect(openRecordOf(new URLSearchParams('focus=person&id=ana&disposal=part:9'))).toEqual({
      kind: 'disposal',
      key: 'part:9',
    });
    expect(
      withoutOpenRecord(new URLSearchParams('focus=person&id=ana&disposal=part:9')).toString(),
    ).toBe('focus=person&id=ana');
  });

  // feliz
  it('balances direct groups to the left and machines to the right in multi-column grids when both exist', () => {
    const directTickets = Array.from({ length: 10 }, (_, idx) =>
      node(`ticket:${idx + 100}`, 'ticket', `CH-0${idx + 100}`, { isPending: idx === 0 }),
    );
    const mixed: TraceabilityGraph = {
      focusId: 'department:3',
      nodes: [
        node('department:3', 'department', 'Paralegal'),
        node('computer:1', 'computer', 'Computador 01'),
        ...directTickets,
      ],
      edges: [
        edge('department:3', 'computer:1', { label: 'departamento' }),
        ...directTickets.map((ticket) =>
          edge('department:3', ticket.id, { label: 'chamado', isPending: ticket.isPending }),
        ),
      ],
    };

    const map = buildTraceabilityMap(mixed);
    const ticketIsland = map.nodes.find((item) => item.id === 'island:direct:ticket')!;
    const computerIsland = map.nodes.find((item) => item.id === 'island:computer:1')!;
    const hub = map.nodes.find((item) => item.id === 'department:3')!;

    expect(ticketIsland.position.x).toBeLessThan(hub.position.x);
    expect(computerIsland.position.x).toBeGreaterThan(hub.position.x);
    expect(ticketIsland.width).toBeGreaterThan(700);
    expect(map.edges.find((item) => item.id === 'department:3->island:direct:ticket')).toMatchObject(
      {
        label: '10 chamados',
        sourceHandle: 'left',
        targetHandle: 'right',
        animated: true,
      },
    );
    expect(map.edges.find((item) => item.id === 'department:3->computer:1')).toMatchObject({
      sourceHandle: 'right',
      targetHandle: 'left',
    });
    expect(map.edges).toHaveLength(2);
  });

  // feliz
  it('counts categories and filters the graph keeping bridge computers connected', () => {
    expect(traceabilityCategoryCounts(GRAPH)).toEqual({
      computer: 2,
      ticket: 1,
      stock: 1,
      disposal: 0,
      task: 0,
    });

    const onlyTickets = filterTraceabilityGraph(GRAPH, ['ticket']);
    expect(onlyTickets.nodes.map((item) => item.id).sort()).toEqual([
      'computer:1',
      'department:3',
      'person:ana',
      'person:bia',
      'ticket:9',
    ]);
    expect(onlyTickets.nodes.some((item) => item.id === 'computer:2')).toBe(false);
    expect(onlyTickets.nodes.some((item) => item.id === 'part:4')).toBe(false);
  });

  // triste
  it('returns an empty graph when a selected filter matches no nodes and rejects malformed disposal keys', () => {
    expect(filterTraceabilityGraph(GRAPH, ['disposal'])).toEqual({
      focusId: 'department:3',
      nodes: [],
      edges: [],
    });
    expect(openRecordOf(new URLSearchParams('disposal=invalid:abc'))).toBeNull();
    expect(traceabilitySummaryText({ focusId: 'person:x', nodes: [], edges: [] })).toBe('');
  });

  // feliz
  it('formats singular and plural category counts for the bottom summary pill', () => {
    expect(traceabilitySummaryText(GRAPH)).toBe('2 máquinas · 1 chamado · 1 item de estoque');
  });

  // feliz
  it('projects linked nodes into sorted list/card items, filtering strictly by selected categories while preserving connections', () => {
    const params = new URLSearchParams('focus=department&id=3');
    const allItems = buildTraceabilityItems(GRAPH, params);

    /* O próprio foco (department:3) não entra como linha; ficam máquinas, pessoas, chamado e peça. */
    expect(allItems.map((item) => item.id)).toEqual([
      'computer:1',
      'computer:2',
      'person:ana',
      'person:bia',
      'ticket:9',
      'part:4',
    ]);
    expect(allItems.find((item) => item.id === 'ticket:9')).toMatchObject({
      kindLabel: 'Chamado',
      connectedTo: ['PC-FISCAL-01'],
      isPending: true,
      href: '?focus=department&id=3&ticket=9',
    });
    expect(allItems.find((item) => item.id === 'person:ana')).toMatchObject({
      personId: 'ana',
      connectedTo: ['PC-FISCAL-01'],
      href: '?focus=person&id=ana',
    });
    expect(traceabilityItemsSummaryText(allItems)).toBe(
      '2 máquinas · 1 chamado · 1 item de estoque · 2 pessoas',
    );

    const onlyTickets = buildTraceabilityItems(GRAPH, params, ['ticket']);
    expect(onlyTickets.map((item) => item.id)).toEqual(['ticket:9']);
    expect(onlyTickets[0]!.connectedTo).toEqual(['PC-FISCAL-01']);
    expect(traceabilityItemsSummaryText(onlyTickets)).toBe('1 chamado');
  });

  // triste
  it('returns an empty list when only the focus node exists or no item matches the active filters', () => {
    expect(
      buildTraceabilityItems({
        focusId: 'department:3',
        nodes: [node('department:3', 'department', 'Fiscal')],
        edges: [],
      }),
    ).toEqual([]);
    expect(buildTraceabilityItems(GRAPH, new URLSearchParams(), ['disposal'])).toEqual([]);
    expect(traceabilityItemsSummaryText([])).toBe('');
  });

  // feliz
  it('builds a collapsible tree for department focus with computers, nested relations and direct groups', () => {
    const withDirect: TraceabilityGraph = {
      ...GRAPH,
      nodes: [
        ...GRAPH.nodes,
        node('ticket:15', 'ticket', 'CH-0015', { sublabel: 'Impressora travada', isPending: true }),
      ],
      edges: [
        ...GRAPH.edges,
        edge('department:3', 'ticket:15', { label: 'chamado', isPending: true }),
      ],
    };

    const rows = buildTraceabilityTree(withDirect, new URLSearchParams('focus=department&id=3'));
    expect(rows.map((row) => row.id)).toEqual(['computer:1', 'computer:2', 'group:direct:ticket']);
    expect(rows[0]).toMatchObject({
      rowKind: 'item',
      label: 'PC-FISCAL-01',
      isPending: true,
    });
    expect(rows[0]!.children.map((child) => child.item.id)).toEqual([
      'person:ana',
      'person:bia',
      'ticket:9',
      'part:4',
    ]);
    expect(rows[1]!.children).toEqual([]);
    expect(rows[2]).toMatchObject({
      rowKind: 'group',
      label: 'Chamados diretos',
      sublabel: 'Sem computador vinculado',
      isPending: true,
    });
    expect(rows[2]!.children.map((child) => child.item.id)).toEqual(['ticket:15']);
  });

  // feliz
  it('preserves bridge computers with only matching children when category filters are active in the tree', () => {
    const rows = buildTraceabilityTree(GRAPH, new URLSearchParams('focus=department&id=3'), [
      'ticket',
    ]);

    expect(rows.map((row) => row.id)).toEqual(['computer:1']);
    expect(rows[0]!.children.map((child) => child.item.id)).toEqual(['ticket:9']);
  });

  // feliz
  it('groups linked records by category when the traceability focus is a computer', () => {
    const computerGraph: TraceabilityGraph = {
      focusId: 'computer:1',
      nodes: [
        node('computer:1', 'computer', 'PC-FISCAL-01'),
        node('department:3', 'department', 'Fiscal'),
        node('person:ana', 'person', 'Ana Souza'),
        node('ticket:9', 'ticket', 'CH-0009', { isPending: true }),
        node('part:4', 'part', 'Monitor 24"'),
      ],
      edges: [
        edge('department:3', 'computer:1', { label: 'departamento' }),
        edge('person:ana', 'computer:1', { label: 'responsável' }),
        edge('computer:1', 'ticket:9', { label: 'chamado', isPending: true }),
        edge('computer:1', 'part:4', { label: '2 un.' }),
      ],
    };

    const rows = buildTraceabilityTree(computerGraph, new URLSearchParams('focus=computer&id=1'));
    expect(rows.map((row) => ({ id: row.id, label: row.label }))).toEqual([
      { id: 'group:anchors', label: 'Departamento e responsáveis' },
      { id: 'group:direct:ticket', label: 'Chamados' },
      { id: 'group:direct:stock', label: 'Estoque' },
    ]);
    expect(rows[0]!.children.map((child) => child.relationLabel)).toEqual([
      'departamento',
      'responsável',
    ]);
    expect(rows[2]!.children[0]).toMatchObject({ relationLabel: '2 un.' });
  });

  // feliz
  it('duplicates a shared item under each linked computer with distinct keys and marks past machines on person focus', () => {
    const personGraph: TraceabilityGraph = {
      focusId: 'person:ana',
      nodes: [
        node('person:ana', 'person', 'Ana Souza'),
        node('computer:1', 'computer', 'PC-01'),
        node('computer:2', 'computer', 'PC-02'),
        node('part:4', 'part', 'Monitor 24"'),
      ],
      edges: [
        edge('person:ana', 'computer:1', { label: 'responsável' }),
        edge('person:ana', 'computer:2', { label: 'teve', isPast: true }),
        edge('computer:1', 'part:4', { label: '1 un.' }),
        edge('computer:2', 'part:4', { label: '1 un.' }),
      ],
    };

    const rows = buildTraceabilityTree(personGraph, new URLSearchParams('focus=person&id=ana'));
    expect(rows.map((row) => ({ id: row.id, isPast: row.isPast }))).toEqual([
      { id: 'computer:1', isPast: false },
      { id: 'computer:2', isPast: true },
    ]);
    expect(rows[0]!.children[0]!.key).toBe('computer:1->part:4');
    expect(rows[1]!.children[0]!.key).toBe('computer:2->part:4');
  });

  // triste
  it('returns an empty tree when the graph has only the focus node or no item matches filters', () => {
    expect(
      buildTraceabilityTree({
        focusId: 'department:3',
        nodes: [node('department:3', 'department', 'Fiscal')],
        edges: [],
      }),
    ).toEqual([]);
    expect(buildTraceabilityTree(GRAPH, new URLSearchParams(), ['disposal'])).toEqual([]);
  });
});
