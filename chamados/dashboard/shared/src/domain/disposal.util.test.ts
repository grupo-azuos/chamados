import { describe, expect, it } from 'vitest';

import {
  DISPOSAL_ORIGINS,
  DISPOSAL_TYPES,
  disposalOriginLabel,
  disposalOriginTone,
  disposalReasonFromType,
  disposalTypeFromReason,
  disposalTypeHint,
  disposalTypeLabel,
  disposalTypeTone,
  isDisposed,
} from './disposal.util';

describe('disposal catalog', () => {
  // feliz
  it('labels every type and origin, with hints, tones and stock reason mapping', () => {
    for (const type of DISPOSAL_TYPES) {
      expect(disposalTypeLabel(type)).toBeTruthy();
      expect(disposalTypeHint(type)).toBeTruthy();
    }
    for (const origin of DISPOSAL_ORIGINS) {
      expect(disposalOriginLabel(origin)).toBeTruthy();
      expect(disposalOriginTone(origin)).toBeTruthy();
    }
    expect(disposalOriginLabel('computer')).toBe('Máquinas');
    expect(disposalOriginLabel('part')).toBe('Estoque');
    expect(disposalTypeLabel('Placa queimada')).toBe('Placa queimada');
    expect(disposalTypeHint('Placa queimada')).toBe('');
    expect(disposalTypeTone('defect')).toBe('warning');
    expect(disposalTypeTone('Placa queimada')).toBe('warning');
    expect(disposalTypeTone('scrap')).toBe('neutral');
    expect(disposalReasonFromType('defect')).toBe('broken');
    expect(disposalReasonFromType('Placa queimada')).toBe('broken');
    expect(disposalReasonFromType('scrap')).toBe('obsolete');
    expect(disposalTypeFromReason('broken')).toBe('defect');
  });

  // triste
  it('tells a disposed machine from one still in use and falls back unknown reasons to scrap', () => {
    expect(isDisposed({ disposedAt: '2026-10-20T12:00:00.000Z' })).toBe(true);
    expect(isDisposed({ disposedAt: null })).toBe(false);
    expect(disposalTypeFromReason(null)).toBe('scrap');
    expect(disposalTypeFromReason('obsolete')).toBe('scrap');
  });
});
