import { createQuery } from '@tanstack/svelte-query';
import { derived, writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { softwareProjectsApi } from '$lib/api/software-projects.api';
import { ticketsApi } from '$lib/api/tickets.api';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { persistedFilterStore } from '$lib/hooks/use-persisted-filters/use-persisted-filters.svelte';
import { TICKETS_QUERY_KEY } from '$lib/hooks/use-ticket-list/use-ticket-list.svelte';
import {
  parseProjectMapPrefs,
  searchProjectMapEntries,
  type ProjectMapModel,
  type ProjectMapPrefs,
} from '$lib/hooks/use-project-map/use-project-map.svelte';

/**
 * O MODEL DO MAPA DE UM SISTEMA NA CENTRAL — o mesmo mapa leve (Clusters e Timeline Fluxo) da tela
 * de Projetos, focado em um sistema só, para quem pede chamado acompanhar o andamento e prazos.
 */
export type SupportSystemMapModel = Omit<ProjectMapModel, 'data'> & {
  data: Omit<ProjectMapModel['data'], 'view'> & { name: string | null };
};

const DEFAULTS: ProjectMapPrefs = {
  view: 'map',
  mapMode: 'clusters',
  statusFilter: 'all',
  groupBy: 'project',
  projectIds: [],
  from: null,
  to: null,
  personId: '',
};

export function useSupportSystemMapModel(id: number): SupportSystemMapModel {
  let search = $state('');
  const prefsStore = persistedFilterStore<ProjectMapPrefs>({
    screen: 'support-system-map',
    defaults: DEFAULTS,
    parse: parseProjectMapPrefs,
  });
  const prefs = mirrorStore(prefsStore);
  const map = mirrorStore(
    createQuery(
      derived(prefsStore, (current) => ({
        queryKey: ['support', 'systems', id, 'map', current.from, current.to, current.personId],
        queryFn: () =>
          softwareProjectsApi.supportMap(id, {
            from: current.from,
            to: current.to,
            personId: current.personId,
          }),
      })),
    ),
  );
  /* Só quem atende o módulo Sistema (admins de Sistema + super-admins), igual a Chamados. */
  const people = mirrorStore(
    createQuery(
      writable({
        queryKey: [...TICKETS_QUERY_KEY, 'assignee-options', 'sistema'],
        queryFn: () => ticketsApi.assigneeOptions('sistema'),
        staleTime: 5 * 60_000,
      }),
    ),
  );
  const update = (change: Partial<ProjectMapPrefs>) =>
    prefsStore.update((current) => ({ ...current, ...change }));

  return {
    data: {
      get search() {
        return search;
      },
      get mapMode() {
        return prefs.current.mapMode;
      },
      get statusFilter() {
        return prefs.current.statusFilter;
      },
      get groupBy() {
        return prefs.current.groupBy;
      },
      get name() {
        return map.current.data?.entries[0]?.project.name ?? null;
      },
      get entries() {
        return searchProjectMapEntries(map.current.data?.entries ?? [], search);
      },
      projects: [],
      projectIds: [],
      get period() {
        return { from: prefs.current.from, to: prefs.current.to };
      },
      get personId() {
        return prefs.current.personId;
      },
      get people() {
        return (people.current.data ?? []).map((person) => ({
          id: person.id,
          name: person.name,
          photo: person.avatarUrl ?? null,
        }));
      },
    },
    state: {
      get isLoading() {
        return map.current.isPending;
      },
      get error() {
        return map.current.error ? readError(map.current.error) : null;
      },
    },
    actions: {
      onSearchChange: (value) => {
        search = value;
      },
      onViewChange: () => {},
      onMapModeChange: (mapMode) => update({ mapMode }),
      onStatusFilterChange: (statusFilter) => update({ statusFilter }),
      onGroupByChange: (groupBy) => update({ groupBy }),
      onProjectsChange: () => {},
      onPeriodChange: (period) => update({ from: period.from, to: period.to }),
      onPersonChange: (personId) => update({ personId }),
      onCopyShareLink: () => {},
    },
  };
}
