import { beforeEach, describe, expect, it, vi } from 'vitest';

const STORAGE_KEY = 'azuos-table-view';

/** O estado mora num `$state` de escopo de módulo — cada teste precisa de um módulo novo. */
async function freshTableView() {
  vi.resetModules();

  return import('./use-table-view.svelte');
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('useTableViewModel', () => {
  // feliz
  it('starts on cards when nothing was saved yet', async () => {
    const { useTableViewModel } = await freshTableView();

    expect(useTableViewModel().view).toBe('cards');
    expect(useTableViewModel().forceCards).toBe(true);
  });

  it('switches to the list (automatic) and keeps the choice', async () => {
    const { useTableViewModel } = await freshTableView();
    const tableView = useTableViewModel();

    tableView.actions.onToggle();

    expect(tableView.view).toBe('auto');
    expect(tableView.forceCards).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('auto');
  });

  it('toggling again goes back to cards', async () => {
    const { useTableViewModel } = await freshTableView();
    const tableView = useTableViewModel();

    tableView.actions.onToggle();
    tableView.actions.onToggle();

    expect(tableView.view).toBe('cards');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('cards');
  });

  it('keeps the list for whoever chose it before', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'auto');
    const { useTableViewModel } = await freshTableView();

    expect(useTableViewModel().forceCards).toBe(false);
  });

  it('shares the choice among every caller of the hook — not one copy per screen', async () => {
    const { useTableViewModel } = await freshTableView();

    useTableViewModel().actions.onToggle();

    expect(useTableViewModel().forceCards).toBe(false);
  });

  // triste
  it('ignores an invalid saved value and falls back to cards', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'tabela-mesmo-sempre');
    const { useTableViewModel } = await freshTableView();

    expect(useTableViewModel().view).toBe('cards');
  });
});
