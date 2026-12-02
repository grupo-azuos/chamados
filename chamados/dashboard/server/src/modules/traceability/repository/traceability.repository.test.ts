import { describe, expect, it } from 'vitest';

import {
  aggregateParts,
  disposalSublabelOf,
  type FactsScope,
  matchesLegacyName,
  mergeInventoryItems,
  mergeTaskRows,
  resolveComputerId,
  ticketRelationOf,
} from './traceability.repository';

const PERSON_SCOPE: FactsScope = {
  computerIds: [3],
  responsibles: { personId: 'u-ana' },
  tickets: 'all',
  withParts: true,
  withInventory: true,
  withDisposals: true,
  person: { id: 'u-ana', name: 'Ana Prado' },
};

describe('traceability repository helpers', () => {
  // feliz
  it('resolves computer link from machine directly or via ticket map', () => {
    const computers = new Set([3, 4]);
    const ticketComputers = new Map([[70, 4]]);

    expect(resolveComputerId(3, null, computers, ticketComputers)).toBe(3);
    expect(resolveComputerId(null, 70, computers, ticketComputers)).toBe(4);
    expect(resolveComputerId(99, 70, computers, ticketComputers)).toBe(4);
  });

  // triste
  it('returns null when neither computer nor ticket computer is inside the graph scope', () => {
    expect(resolveComputerId(99, 80, new Set([3]), new Map([[70, 3]]))).toBeNull();
  });

  // feliz
  it('identifies ticket relations for requester, assignee, watcher and legacy names', () => {
    const base = {
      id: 1,
      computerId: null,
      linkedComputerId: null,
      requesterId: null,
      requesterName: 'Outro',
      assigneeId: null,
      assignee: null,
      isWatcher: false,
      status: 'open' as const,
      description: 'Teste',
    };

    expect(ticketRelationOf({ ...base, requesterId: 'u-ana' }, PERSON_SCOPE, 'ana prado')).toBe(
      'requester',
    );
    expect(ticketRelationOf({ ...base, assigneeId: 'u-ana' }, PERSON_SCOPE, 'ana prado')).toBe(
      'assignee',
    );
    expect(ticketRelationOf({ ...base, isWatcher: true }, PERSON_SCOPE, 'ana prado')).toBe(
      'watcher',
    );
    expect(
      ticketRelationOf({ ...base, requesterName: '  Ana Prado ' }, PERSON_SCOPE, 'ana prado'),
    ).toBe('requester');
    expect(ticketRelationOf({ ...base, assignee: 'ana prado' }, PERSON_SCOPE, 'ana prado')).toBe(
      'assignee',
    );
  });

  // triste
  it('does not match legacy name when an explicit id already exists or name is blank', () => {
    expect(matchesLegacyName('u-other', 'Ana Prado', 'ana prado')).toBe(false);
    expect(matchesLegacyName(null, null, 'ana prado')).toBe(false);
    expect(matchesLegacyName(null, 'Ana Prado', null)).toBe(false);
  });

  // feliz
  it('aggregates settled and pending parts per source and preserves pending flag', () => {
    const parts = aggregateParts(
      [
        { partId: 9, computerId: 3, ticketId: null, name: 'SSD 480 GB', quantity: 1, isPending: false },
        { partId: 9, computerId: null, ticketId: 50, name: 'SSD 480 GB', quantity: 2, isPending: true },
        { partId: 12, computerId: null, ticketId: null, name: 'Mouse USB', quantity: 1, isPending: false },
      ],
      PERSON_SCOPE,
      new Set([3]),
      new Map([[50, 3]]),
    );

    expect(parts).toEqual([
      {
        partId: 9,
        computerId: 3,
        personId: null,
        departmentId: null,
        name: 'SSD 480 GB',
        quantity: 3,
        isPending: true,
      },
      {
        partId: 12,
        computerId: null,
        personId: 'u-ana',
        departmentId: null,
        name: 'Mouse USB',
        quantity: 1,
        isPending: false,
      },
    ]);
  });

  // triste
  it('drops orphan parts and tasks when scope has neither computer nor person/department owner', () => {
    const computerOnlyScope: FactsScope = {
      computerIds: [3],
      responsibles: 'all',
      tickets: 'all',
      withParts: true,
    };

    expect(
      aggregateParts(
        [{ partId: 9, computerId: null, ticketId: null, name: 'Cabo', quantity: 1, isPending: false }],
        computerOnlyScope,
        new Set([3]),
        new Map(),
      ),
    ).toEqual([]);

    expect(
      mergeTaskRows(
        [{ id: 1, computerId: null, ticketId: null, title: 'Solta', relation: 'owner' }],
        computerOnlyScope,
        new Set([3]),
        new Map(),
      ),
    ).toEqual([]);
  });

  // feliz
  it('merges owned and reserved inventory items without duplicating ids and deduplicates tasks preferring computer link', () => {
    const mergedInventory = mergeInventoryItems(
      [{ id: 8, name: 'Cadeira', sublabel: 'PAT-008', personId: 'u-ana', departmentId: null }],
      [
        {
          id: 8,
          name: 'Cadeira',
          sublabel: 'Reservado em chamado',
          personId: 'u-ana',
          departmentId: null,
          quantity: 1,
          isPending: true,
        },
        {
          id: 9,
          name: 'Mesa',
          sublabel: 'Reservado em chamado',
          personId: 'u-ana',
          departmentId: null,
          quantity: 2,
          isPending: true,
        },
      ],
    );

    expect(mergedInventory).toHaveLength(2);
    expect(mergedInventory.find((item) => item.id === 8)).toMatchObject({
      sublabel: 'PAT-008',
      isPending: true,
      quantity: 1,
    });

    const tasks = mergeTaskRows(
      [
        { id: 10, computerId: null, ticketId: null, title: 'Preventiva', relation: 'owner' },
        { id: 10, computerId: 3, ticketId: null, title: 'Preventiva', relation: 'computer' },
      ],
      PERSON_SCOPE,
      new Set([3]),
      new Map(),
    );

    expect(tasks).toEqual([
      {
        id: 10,
        computerId: 3,
        personId: null,
        departmentId: null,
        relation: 'computer',
        title: 'Preventiva',
        isOpen: true,
      },
    ]);
    expect(disposalSublabelOf('defect', null)).toBe('Com defeito');
    expect(disposalSublabelOf(null, 'broken')).toBe('Quebrou');
    expect(disposalSublabelOf(null, null)).toBeNull();
  });
});
