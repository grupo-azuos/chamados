import { describe, expect, it } from 'vitest';

import { openRecordOf, withoutOpenRecord } from '$lib/utils/traceability-map.util';
import { choiceOf, parseTraceabilityPrefs } from './use-traceability.svelte';

describe('traceability prefs and address', () => {
  // feliz
  it('keeps where the map starts from, and reads it from the address', () => {
    expect(parseTraceabilityPrefs({ focus: 'person', id: 'u-1' })).toEqual({
      focus: 'person',
      id: 'u-1',
    });
    expect(parseTraceabilityPrefs({ focus: 'person', id: 'u-1', view: 'cards' })).toEqual({
      focus: 'person',
      id: 'u-1',
      view: 'cards',
    });
    expect(parseTraceabilityPrefs({ focus: 'person', id: 'u-1', view: 'unknown' })).toEqual({
      focus: 'person',
      id: 'u-1',
    });
    expect(choiceOf(new URLSearchParams('focus=computer&id=4&ticket=52'))).toEqual({
      focus: 'computer',
      id: '4',
    });
    expect(openRecordOf(new URLSearchParams('focus=person&id=u-1&inventory=8'))).toEqual({
      kind: 'inventory',
      id: 8,
    });
    expect(openRecordOf(new URLSearchParams('focus=person&id=u-1&disposal=part:42'))).toEqual({
      kind: 'disposal',
      key: 'part:42',
    });
    expect(
      withoutOpenRecord(new URLSearchParams('focus=person&id=u-1&disposal=part:42')).toString(),
    ).toBe('focus=person&id=u-1');
  });

  // triste
  it('falls back when what was saved or the address is broken', () => {
    expect(parseTraceabilityPrefs({ focus: 'planet', id: 3 })).toEqual({
      focus: 'computer',
      id: '',
    });
    expect(parseTraceabilityPrefs(null)).toBeNull();
    expect(choiceOf(new URLSearchParams('focus=planet&id=4'))).toBeNull();
    expect(openRecordOf(new URLSearchParams('focus=person&id=u-1&disposal=bad:x'))).toBeNull();
    expect(openRecordOf(new URLSearchParams('focus=person&id=u-1&inventory=0'))).toBeNull();
  });
});
