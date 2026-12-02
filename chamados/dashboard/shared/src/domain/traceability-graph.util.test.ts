import { describe, expect, it } from 'vitest';

import { type TraceabilityFacts, traceabilityGraph } from './traceability-graph.util';

function facts(over: Partial<TraceabilityFacts> = {}): TraceabilityFacts {
  return {
    computers: [{ id: 3, label: 'Computador 02', sublabel: 'PARALEGAL-D02', departmentId: 7 }],
    responsibles: [
      { computerId: 3, personId: 'ana', isCurrent: true },
      { computerId: 3, personId: 'bia', isCurrent: false },
    ],
    tickets: [
      { id: 56, computerId: 3, protocol: 'CH-0056', title: 'Não liga', isOpen: true },
      { id: 40, computerId: 3, protocol: 'CH-0040', title: 'Lento', isOpen: false },
    ],
    parts: [{ partId: 9, computerId: 3, name: 'SSD 480 GB', quantity: 1 }],
    tasks: [{ id: 12, computerId: 3, title: 'Preventiva', isOpen: true }],
    departmentName: (id) => (id === 7 ? 'Paralegal' : null),
    person: (id) =>
      id === 'ana'
        ? { name: 'Ana Prado', avatarUrl: null }
        : { name: 'Bia Costa', avatarUrl: null },
    ...over,
  };
}

describe('traceabilityGraph', () => {
  // feliz
  it('links the machine to its department, current and past owners, tickets, parts and tasks', () => {
    const graph = traceabilityGraph('computer:3', facts());

    expect(graph.nodes.map((node) => node.id).sort()).toEqual(
      [
        'computer:3',
        'department:7',
        'part:9',
        'person:ana',
        'person:bia',
        'task:12',
        'ticket:40',
        'ticket:56',
      ].sort(),
    );
    expect(graph.nodes.find((node) => node.id === 'person:bia')?.isPast).toBe(true);
    expect(graph.edges.find((item) => item.id === 'computer:3->ticket:56')).toMatchObject({
      isPending: true,
    });
    expect(graph.edges.find((item) => item.id === 'computer:3->ticket:40')).toMatchObject({
      isPending: false,
    });
    expect(graph.edges.find((item) => item.id === 'person:bia->computer:3')).toMatchObject({
      label: 'teve',
      isPast: true,
    });
  });

  // feliz
  it('keeps one node for the same person across two machines, current if any link is current', () => {
    const graph = traceabilityGraph(
      'person:ana',
      facts({
        computers: [
          { id: 3, label: 'A', sublabel: null, departmentId: null },
          { id: 4, label: 'B', sublabel: null, departmentId: null },
        ],
        responsibles: [
          { computerId: 3, personId: 'ana', isCurrent: false },
          { computerId: 4, personId: 'ana', isCurrent: true },
        ],
        tickets: [],
        parts: [],
        tasks: [],
      }),
    );

    expect(graph.nodes.filter((node) => node.kind === 'person')).toHaveLength(1);
    expect(graph.nodes.find((node) => node.id === 'person:ana')?.isPast).toBe(false);
    expect(graph.edges).toHaveLength(2);
  });

  // triste
  it('names a person or department that left the lists instead of dropping them', () => {
    const graph = traceabilityGraph(
      'computer:3',
      facts({ departmentName: () => null, person: () => null, tickets: [], parts: [], tasks: [] }),
    );

    expect(graph.nodes.find((node) => node.kind === 'department')?.label).toBe('Departamento 7');
    expect(graph.nodes.find((node) => node.id === 'person:ana')?.label).toBe('Fora do diretório');
  });

  // feliz
  it('links tickets, stock, inventory, disposals and tasks directly to a person without any computer', () => {
    const graph = traceabilityGraph(
      'person:ana',
      facts({
        computers: [],
        responsibles: [],
        tickets: [
          {
            id: 70,
            computerId: null,
            personId: 'ana',
            relation: 'requester',
            protocol: 'CH-0070',
            title: 'Sem acesso',
            isOpen: true,
          },
          {
            id: 71,
            computerId: null,
            personId: 'ana',
            relation: 'watcher',
            protocol: 'CH-0071',
            title: 'Impressora',
            isOpen: false,
          },
        ],
        parts: [
          {
            partId: 14,
            computerId: null,
            personId: 'ana',
            name: 'Mouse USB',
            quantity: 2,
            isPending: true,
          },
        ],
        inventoryItems: [
          {
            id: 8,
            name: 'Cadeira Presidente',
            sublabel: 'PAT-008 · Sala 2',
            personId: 'ana',
          },
        ],
        disposals: [
          {
            key: 'part:31',
            label: 'Teclado USB',
            sublabel: 'Com defeito',
            computerId: null,
            personId: 'ana',
            quantity: 1,
          },
          {
            key: 'ticket-stock:4',
            label: 'Fonte 500W',
            sublabel: 'Quebrou',
            computerId: null,
            personId: 'ana',
            isPending: true,
            recordId: 70,
          },
        ],
        tasks: [
          {
            id: 22,
            computerId: null,
            personId: 'ana',
            relation: 'owner',
            title: 'Configurar ramal',
            isOpen: true,
          },
        ],
      }),
    );

    expect(graph.nodes.map((node) => node.id).sort()).toEqual(
      [
        'disposal:part:31',
        'disposal:ticket-stock:4',
        'inventory:8',
        'part:14',
        'person:ana',
        'task:22',
        'ticket:70',
        'ticket:71',
      ].sort(),
    );
    expect(graph.edges.find((item) => item.id === 'person:ana->ticket:70')).toMatchObject({
      label: 'solicitou',
      isPending: true,
    });
    expect(graph.edges.find((item) => item.id === 'person:ana->ticket:71')).toMatchObject({
      label: 'acompanha',
      isPending: false,
    });
    expect(graph.edges.find((item) => item.id === 'person:ana->part:14')).toMatchObject({
      label: '2 un. · reservado',
      isPending: true,
    });
    expect(graph.edges.find((item) => item.id === 'person:ana->inventory:8')).toMatchObject({
      label: 'patrimônio',
      isPending: false,
    });
    expect(graph.edges.find((item) => item.id === 'person:ana->disposal:part:31')).toMatchObject({
      label: 'descarte',
      isPending: false,
    });
    expect(
      graph.edges.find((item) => item.id === 'person:ana->disposal:ticket-stock:4'),
    ).toMatchObject({
      label: 'descarte previsto',
      isPending: true,
    });
    expect(graph.edges.find((item) => item.id === 'person:ana->task:22')).toMatchObject({
      label: 'responsável',
      isPending: true,
    });
  });

  // feliz
  it('marks disposed computers and connects their disposal node to the machine', () => {
    const graph = traceabilityGraph(
      'computer:3',
      facts({
        computers: [
          {
            id: 3,
            label: 'Computador 02',
            sublabel: 'PARALEGAL-D02',
            departmentId: null,
            isDisposed: true,
          },
        ],
        tickets: [],
        parts: [],
        tasks: [],
        disposals: [
          {
            key: 'computer:3',
            label: 'Computador 02',
            sublabel: 'Com defeito',
            computerId: 3,
          },
        ],
      }),
    );

    expect(graph.nodes.find((node) => node.id === 'computer:3')?.sublabel).toBe(
      'PARALEGAL-D02 · Descartada',
    );
    expect(graph.edges.find((item) => item.id === 'computer:3->disposal:computer:3')).toMatchObject(
      { label: 'descarte', isPending: false },
    );
  });

  // triste
  it('ignores orphan work items that have no computer, person or department to attach to', () => {
    const graph = traceabilityGraph(
      'person:ana',
      facts({
        computers: [],
        responsibles: [],
        tickets: [{ id: 1, computerId: 99, protocol: 'CH-0001', title: 'Avulso', isOpen: true }],
        parts: [{ partId: 2, computerId: null, name: 'Cabo', quantity: 1 }],
        inventoryItems: [{ id: 3, name: 'Mesa', sublabel: null }],
        disposals: [{ key: 'manual:1', label: 'Mouse', sublabel: 'Lixo', computerId: null }],
        tasks: [{ id: 4, computerId: null, title: 'Avulsa', isOpen: true }],
      }),
    );

    expect(graph.nodes).toEqual([]);
    expect(graph.edges).toEqual([]);
    expect(graph.hasMoreTickets).toBeUndefined();
  });

  // feliz
  it('propagates hasMoreTickets so the UI never hides truncation silently', () => {
    const graph = traceabilityGraph('person:ana', facts({ hasMoreTickets: true }));

    expect(graph.hasMoreTickets).toBe(true);
  });
});
