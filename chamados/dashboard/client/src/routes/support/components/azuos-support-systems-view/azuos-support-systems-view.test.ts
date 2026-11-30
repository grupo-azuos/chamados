import { type SupportSystem } from '@template/shared/schemas/project-map.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import View, { supportMovedField } from './azuos-support-systems-view.svelte';

/* Dados inventados. */
const paralegal: SupportSystem = {
  id: 1,
  name: 'Paralegal',
  description: 'Alvarás e contratos',
  status: 'active',
  openTickets: 3,
  openIssues: 5,
  lastActivityAt: '2026-11-23T10:00:00.000Z',
};

function setup(
  over: {
    systems?: SupportSystem[];
    layout?: 'card' | 'table';
    state?: Partial<typeof SETTLED_DATA_VIEW>;
  } = {},
) {
  const systems = over.systems ?? [paralegal];
  const actions = { ...dataViewActionsOf(() => vi.fn()), onOpen: vi.fn(), onRetry: vi.fn() };
  render(View, {
    props: {
      data: {
        systems,
        visibleSystems: systems,
        total: systems.length,
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', systems.length),
          cardCounts: { active: 1, maintenance: 0, 'with-tickets': 1, 'with-issues': 1 },
          indicatorCounts: { deprecated: 0, moved: 1, still: 0 },
        }),
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosSupportSystemsView', () => {
  // feliz
  it('shows how each system is going, filters by a card and opens its map', async () => {
    const actions = setup();

    expect(screen.getByText(/Último movimento em/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Com issues abertas 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('with-issues');
    await userEvent.click(screen.getByRole('button', { name: /Ver o andamento de Paralegal/ }));
    expect(actions.onOpen).toHaveBeenCalledWith(1);
  });

  // feliz
  it('opens the map from the whole table row, with the last move beside the search', async () => {
    const actions = setup({ layout: 'table' });

    await userEvent.click(screen.getByRole('row', { name: 'Ver o andamento de Paralegal' }));
    expect(actions.onOpen).toHaveBeenCalledWith(1);
    expect(supportMovedField('7d').value).toBe('7d');
    expect(screen.queryByRole('button', { name: /^Filtros/ })).toBeNull();
  });

  // triste
  it('says when nothing was found and when the list failed', async () => {
    setup({ systems: [], state: { isFilteredOut: true, hasFilter: true } });
    expect(screen.getByText('Nenhum sistema encontrado')).toBeInTheDocument();
  });

  // triste
  it('shows the failure with a way to try again', async () => {
    const actions = setup({ systems: [], state: { error: 'Fora do ar.' } });

    await userEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(actions.onRetry).toHaveBeenCalled();
  });
});
