import { describe, expect, it } from 'vitest';

import {
  createDisposalReasonSchema,
  createDisposalSchema,
  disposalListQuerySchema,
  updateManualDisposalSchema,
} from './disposal.schema';

describe('disposal schemas', () => {
  // feliz
  it('accepts dynamic motivos, optional notes and computer, part and manual disposal payloads', () => {
    expect(
      createDisposalSchema.parse({
        origin: 'computer',
        computerId: 4,
        type: 'Placa-mãe queimada',
        reason: '',
        ticketId: 12,
      }),
    ).toMatchObject({ origin: 'computer', computerId: 4, type: 'Placa-mãe queimada', reason: null, ticketId: 12 });

    expect(
      createDisposalSchema.parse({
        origin: 'part',
        partId: 9,
        quantity: 2,
        type: 'Tela trincada',
        reason: 'Monitor com linha vertical',
        ticketId: 15,
      }),
    ).toMatchObject({ origin: 'part', partId: 9, quantity: 2, type: 'Tela trincada', ticketId: 15 });

    expect(
      createDisposalSchema.parse({
        origin: 'manual',
        name: 'Fonte ATX 500W queimada',
        category: 'Monitor 75HZ FHD',
        quantity: 1,
        type: 'Obsolescência',
        partId: 9,
        ticketId: 18,
      }),
    ).toMatchObject({
      origin: 'manual',
      name: 'Fonte ATX 500W queimada',
      category: 'Monitor 75HZ FHD',
      type: 'Obsolescência',
      partId: 9,
      ticketId: 18,
    });

    expect(createDisposalReasonSchema.parse({ name: '  Sem conserto  ' })).toEqual({
      name: 'Sem conserto',
    });

    expect(
      disposalListQuerySchema.parse({ origin: 'part', type: 'Tela trincada', ticketId: 15, archived: 'only' }),
    ).toEqual({
      origin: 'part',
      type: 'Tela trincada',
      ticketId: 15,
      archived: 'only',
    });

    expect(
      updateManualDisposalSchema.parse({
        name: 'Fonte ATX 600W',
        quantity: 2,
        type: 'Ruído excessivo',
        reason: '   ',
        ticketId: null,
      }),
    ).toMatchObject({ name: 'Fonte ATX 600W', quantity: 2, reason: null, ticketId: null });
  });

  // triste
  it('rejects blank motivos, invalid quantities and missing required identifiers', () => {
    expect(updateManualDisposalSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(updateManualDisposalSchema.safeParse({ quantity: 0 }).success).toBe(false);
    expect(createDisposalReasonSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(
      createDisposalSchema.safeParse({
        origin: 'computer',
        computerId: 4,
        type: '   ',
        reason: 'Detalhe',
      }).success,
    ).toBe(false);

    expect(
      createDisposalSchema.safeParse({
        origin: 'part',
        partId: 9,
        quantity: 0,
        type: 'Queimado',
        reason: 'Quebrado',
      }).success,
    ).toBe(false);

    expect(
      createDisposalSchema.safeParse({
        origin: 'manual',
        name: '',
        type: 'Sem conserto',
        reason: 'Sem conserto',
      }).success,
    ).toBe(false);
  });
});
