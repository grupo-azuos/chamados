import { describe, expect, it } from 'vitest';

import {
  createDisposalSchema,
  disposalListQuerySchema,
  updateManualDisposalSchema,
} from './disposal.schema';

describe('disposal schemas', () => {
  // feliz
  it('accepts computer, part and manual disposal payloads with optional ticket links', () => {
    expect(
      createDisposalSchema.parse({
        origin: 'computer',
        computerId: 4,
        type: 'scrap',
        reason: 'Placa-mãe queimada',
        ticketId: 12,
      }),
    ).toMatchObject({ origin: 'computer', computerId: 4, ticketId: 12 });

    expect(
      createDisposalSchema.parse({
        origin: 'part',
        partId: 9,
        quantity: 2,
        type: 'defect',
        reason: 'Monitor com linha vertical',
        ticketId: 15,
      }),
    ).toMatchObject({ origin: 'part', partId: 9, quantity: 2, ticketId: 15 });

    expect(
      createDisposalSchema.parse({
        origin: 'manual',
        name: 'Fonte ATX 500W queimada',
        category: 'Monitor 75HZ FHD',
        quantity: 1,
        type: 'scrap',
        reason: 'Curto após queda de energia',
        partId: 9,
        ticketId: 18,
      }),
    ).toMatchObject({
      origin: 'manual',
      name: 'Fonte ATX 500W queimada',
      category: 'Monitor 75HZ FHD',
      partId: 9,
      ticketId: 18,
    });

    expect(
      disposalListQuerySchema.parse({ origin: 'part', type: 'defect', ticketId: 15, archived: 'only' }),
    ).toEqual({
      origin: 'part',
      type: 'defect',
      ticketId: 15,
      archived: 'only',
    });

    expect(
      updateManualDisposalSchema.parse({
        name: 'Fonte ATX 600W',
        quantity: 2,
        type: 'defect',
        reason: 'Ruído no cooler',
        ticketId: null,
      }),
    ).toMatchObject({ name: 'Fonte ATX 600W', quantity: 2, ticketId: null });
  });

  // triste
  it('rejects empty reasons, invalid quantities and missing required identifiers', () => {
    expect(updateManualDisposalSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(updateManualDisposalSchema.safeParse({ quantity: 0 }).success).toBe(false);
    expect(
      createDisposalSchema.safeParse({
        origin: 'computer',
        computerId: 4,
        type: 'scrap',
        reason: '   ',
      }).success,
    ).toBe(false);

    expect(
      createDisposalSchema.safeParse({
        origin: 'part',
        partId: 9,
        quantity: 0,
        type: 'defect',
        reason: 'Quebrado',
      }).success,
    ).toBe(false);

    expect(
      createDisposalSchema.safeParse({
        origin: 'manual',
        name: '',
        type: 'scrap',
        reason: 'Sem conserto',
      }).success,
    ).toBe(false);
  });
});
