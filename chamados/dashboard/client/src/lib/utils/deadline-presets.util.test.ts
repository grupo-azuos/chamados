import { describe, expect, it } from 'vitest';

import { deadlinePresetsOf, normalizeIsoDay } from './deadline-presets.util';

describe('deadlinePresetsOf', () => {
  // feliz
  it('computes quick deadline dates across month and year boundaries', () => {
    const presets = deadlinePresetsOf('2026-12-30');

    expect(presets).toEqual([
      { key: 'today', label: 'Hoje', iso: '2026-12-30', isDisabled: false },
      { key: 'tomorrow', label: 'Amanhã', iso: '2026-12-31', isDisabled: false },
      { key: 'in_3_days', label: 'Em 3 dias', iso: '2027-01-02', isDisabled: false },
      { key: 'in_7_days', label: 'Em 7 dias', iso: '2027-01-06', isDisabled: false },
      { key: 'in_15_days', label: 'Em 15 dias', iso: '2027-01-14', isDisabled: false },
    ]);
  });

  // triste
  it('disables presets earlier than the task minimum startDate', () => {
    const presets = deadlinePresetsOf('2026-12-02', '2026-12-05');

    expect(presets.map((preset) => [preset.key, preset.isDisabled])).toEqual([
      ['today', true],
      ['tomorrow', true],
      ['in_3_days', false],
      ['in_7_days', false],
      ['in_15_days', false],
    ]);
  });

  // triste
  it('ignores invalid minimum dates without disabling presets', () => {
    const presets = deadlinePresetsOf('2026-12-02', 'not-a-date');

    expect(presets.every((preset) => !preset.isDisabled)).toBe(true);
    expect(normalizeIsoDay('2026-12-02T14:30:00Z')).toBe('2026-12-02');
    expect(normalizeIsoDay('invalida')).toBeNull();
    expect(normalizeIsoDay(null)).toBeNull();
  });
});
