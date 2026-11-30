import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { TEST_NOW, taskFixture } from '$lib/utils/task-fixture.test-support';
import {
  matchesSituation,
  situationParams,
  taskDataViewConfig,
  taskSearchFields,
  taskServerScopeOf,
} from './task-data-view.util';

const TASKS = [
  /* Venceu no dia 22: atrasada. */
  taskFixture({ id: 1, dueDate: '2026-11-22' }),
  /* Vence no dia 25: dentro da semana. */
  taskFixture({
    id: 2,
    dueDate: '2026-11-25',
    owner: null,
    links: [],
    progress: { done: 2, total: 2 },
  }),
  taskFixture({
    id: 3,
    status: 'done',
    dueDate: '2026-11-01',
    origin: 'ticket',
    stage: { id: 4, label: 'Testes', color: '#000', icon: null },
  }),
];

const config = taskDataViewConfig(TEST_NOW.getTime());
const NO_PANEL = { status: '', origin: '', mine: '', archived: '' };

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(TASKS, config, { ...clearedStateOf(config), ...change }).map(
    (row) => row.id,
  );
}

describe('taskDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'open' })).toEqual([1, 2]);
    expect(only({ cardKey: 'overdue' })).toEqual([1]);
    expect(only({ cardKey: 'due-soon' })).toEqual([2]);
    expect(only({ cardKey: 'done' })).toEqual([3]);
  });

  // feliz
  it('cuts by the indicators, the owner and the panel', () => {
    expect(only({ indicatorKeys: ['unowned'] })).toEqual([2]);
    expect(only({ indicatorKeys: ['pending-steps'] })).toEqual([1, 3]);
    expect(only({ indicatorKeys: ['linked'] })).toEqual([1, 3]);
    expect(only({ featured: 'person-ana' })).toEqual([1, 3]);
    expect(only({ panel: { ...NO_PANEL, status: 'stage:4' } })).toEqual([3]);
    expect(only({ panel: { ...NO_PANEL, origin: 'ticket' } })).toEqual([3]);
    expect(only({ panel: { ...NO_PANEL, mine: 'mine' } })).toEqual([1, 2, 3]);
  });

  // feliz
  it('searches the title, the owner and the steps', () => {
    expect(taskSearchFields(TASKS[0]!)).toContain('Instalar');
    expect(only({ search: 'switch ana' })).toEqual([1, 3]);
  });

  // triste
  it('finds nothing when the cuts do not meet, and an archived task only among the archived', () => {
    expect(only({ cardKey: 'done', indicatorKeys: ['unowned'] })).toEqual([]);
    expect(only({ panel: { ...NO_PANEL, archived: 'only' } })).toEqual([]);
    expect(matchesSituation(TASKS[0]!, 'done')).toBe(false);
  });
});

describe('taskServerScopeOf', () => {
  // feliz
  it('sends the owner, the situation, the origin, "mine" and the archived to the server', () => {
    const view = {
      ...clearedStateOf(config),
      featured: 'person-ana',
      panel: { status: 'stage:4', origin: 'ticket', mine: 'mine', archived: 'only' },
    };

    expect(taskServerScopeOf(view, 'switch')).toEqual({
      search: 'switch',
      stageId: 4,
      origin: 'ticket',
      ownerId: 'person-ana',
      mine: true,
      archived: 'only',
    });
  });

  // triste
  it('sends only "in use" when nothing is chosen', () => {
    expect(taskServerScopeOf(clearedStateOf(config), '')).toEqual({
      search: undefined,
      origin: undefined,
      ownerId: undefined,
      mine: undefined,
      archived: 'hide',
    });
    expect(situationParams('')).toEqual({});
    expect(situationParams('open')).toEqual({ status: 'open' });
  });
});
