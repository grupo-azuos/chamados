import { describe, expect, it } from 'vitest';

import { projectMapEntryFixture } from '$lib/utils/project-map.fixture.test-support';
import { parseProjectMapPrefs, searchProjectMapEntries } from './use-project-map.svelte';

describe('project map prefs', () => {
  // feliz
  it('keeps the chosen mode, filters, projects, period and person', () => {
    const saved = {
      view: 'map',
      mapMode: 'timeline',
      statusFilter: 'overdue',
      groupBy: 'deadline',
      projectIds: ['1', '3'],
      from: '2026-11-01',
      to: '2026-11-30',
      personId: 'u-ana',
    };

    expect(parseProjectMapPrefs(saved)).toEqual(saved);
    expect(parseProjectMapPrefs({ mapMode: 'tree' })?.mapMode).toBe('tree');
    expect(parseProjectMapPrefs({ mapMode: 'constellation' })?.mapMode).toBe('constellation');
    expect(parseProjectMapPrefs({ mapMode: 'gantt' })?.mapMode).toBe('gantt');
  });

  // triste
  it('falls back field by field when what was saved is broken', () => {
    expect(
      parseProjectMapPrefs({
        mapMode: 'invalid',
        statusFilter: 'unknown',
        groupBy: 'bad',
        projectIds: [1],
        from: '01/11/2026',
        personId: 3,
      }),
    ).toEqual({
      view: 'cards',
      mapMode: 'clusters',
      statusFilter: 'all',
      groupBy: 'project',
      projectIds: [],
      from: null,
      to: null,
      personId: '',
    });
    expect(parseProjectMapPrefs('x')).toBeNull();
  });
});

describe('searchProjectMapEntries', () => {
  // feliz
  it('matches several terms across project, deliverables, focus and activity fields', () => {
    const entry = projectMapEntryFixture();
    expect(searchProjectMapEntries([entry], 'paralegal clusters')).toEqual([entry]);
    expect(searchProjectMapEntries([entry], 'webhook ana')).toEqual([entry]);
  });

  // triste
  it('shows nothing when one term does not match and restores all projects for an empty search', () => {
    const entry = projectMapEntryFixture();
    expect(searchProjectMapEntries([entry], 'paralegal nonexistent')).toEqual([]);
    expect(searchProjectMapEntries([entry], '')).toEqual([entry]);
  });
});
