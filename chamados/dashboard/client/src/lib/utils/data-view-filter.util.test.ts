import { describe, expect, it } from 'vitest';

import {
  DATA_VIEW_PERIOD_OPTIONS,
  daysSince,
  distinctPeople,
  distinctValues,
  isWithinPeriod,
  personKeyOf,
} from './data-view-filter.util';

const NOW = Date.parse('2026-11-30T15:00:00.000Z');

describe('isWithinPeriod', () => {
  // feliz
  it('places a date in each period', () => {
    expect(isWithinPeriod('2026-11-30T10:00:00.000Z', 'today', NOW)).toBe(true);
    expect(isWithinPeriod('2026-11-25T10:00:00.000Z', '7d', NOW)).toBe(true);
    expect(isWithinPeriod('2026-11-10T10:00:00.000Z', '30d', NOW)).toBe(true);
    expect(isWithinPeriod('2026-09-01T10:00:00.000Z', 'older', NOW)).toBe(true);
    expect(daysSince('2026-11-29T15:00:00.000Z', NOW)).toBe(1);
  });

  // feliz
  it('lets everything through with "any date"', () => {
    expect(isWithinPeriod(null, '', NOW)).toBe(true);
    expect(DATA_VIEW_PERIOD_OPTIONS.map((option) => option.value)).toEqual([
      'today',
      '7d',
      '30d',
      'older',
    ]);
  });

  // triste
  it('keeps out a missing date and a date outside the period', () => {
    expect(isWithinPeriod(null, '7d', NOW)).toBe(false);
    expect(isWithinPeriod('2026-09-01T10:00:00.000Z', '7d', NOW)).toBe(false);
    expect(isWithinPeriod('2026-11-29T10:00:00.000Z', 'today', NOW)).toBe(false);
  });

  // triste
  it('does not filter by an unknown period', () => {
    expect(isWithinPeriod('2026-09-01T10:00:00.000Z', 'decade', NOW)).toBe(true);
  });
});

describe('distinctValues', () => {
  // feliz
  it('lists each value once, in alphabetical order', () => {
    expect(distinctValues(['Bruno', 'Ana', 'Bruno', 'Álvaro'])).toEqual(['Álvaro', 'Ana', 'Bruno']);
  });

  // triste
  it('drops empty values', () => {
    expect(distinctValues([null, '', undefined])).toEqual([]);
  });
});

describe('distinctPeople', () => {
  // feliz
  it('lists each person once by id, in alphabetical order, with the name as id when there is none', () => {
    expect(
      distinctPeople([
        { id: 'u-2', name: 'Bruno' },
        { id: null, name: 'Ana' },
        { id: 'u-2', name: 'Bruno' },
      ]),
    ).toEqual([
      { id: 'Ana', name: 'Ana', photo: null },
      { id: 'u-2', name: 'Bruno', photo: null },
    ]);
    expect(personKeyOf({ id: null, name: ' Ana ' })).toBe('Ana');
  });

  // triste
  it('skips the records without a person', () => {
    expect(distinctPeople([{ id: null, name: null }, { name: '  ' }])).toEqual([]);
    expect(personKeyOf({})).toBe('');
  });
});
