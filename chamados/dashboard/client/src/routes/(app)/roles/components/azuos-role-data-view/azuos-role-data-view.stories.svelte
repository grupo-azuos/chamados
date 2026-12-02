<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type InternalRole } from '@template/shared/schemas/internal-role.schema';
  import { fn } from 'storybook/test';

  import { roleRowsOf } from '$lib/hooks/use-role-list/use-role-list.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';
  import RoleDataView from './azuos-role-data-view.svelte';

  /* Dados inventados: pessoas de exemplo, nada de gente real. */
  function role(over: Partial<InternalRole> = {}): InternalRole {
    return {
      id: 1,
      userId: 'usr_1',
      userEmail: 'pessoa.um@exemplo.com',
      context: 'infra',
      createdAt: '2026-10-01T12:00:00.000Z',
      createdBy: 'admin@exemplo.com',
      updatedAt: null,
      updatedBy: null,
      ...over,
    };
  }

  const people = roleRowsOf(
    [
      role(),
      role({ id: 2, context: 'sistema' }),
      role({ id: 3, userId: 'usr_2', userEmail: 'pessoa.dois@exemplo.com', context: 'manutencao' }),
    ],
    [{ id: 'usr_1', name: 'Pessoa Um', email: 'pessoa.um@exemplo.com', role: 'admin' }],
  );
  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', people.length),
    cardCounts: { sistema: 1, infra: 1, manutencao: 1, all: 0 },
    indicatorCounts: { single: 1, outside: 1 },
  });
  const data = {
    currentUser: { name: 'Quem usa', email: 'quem@exemplo.com', role: 'superadmin' },
    people,
    visiblePeople: people,
    roleLabels: ['Administrador', 'Usuário'],
    creators: ['admin@exemplo.com'],
    view,
  };
  const actions = { ...dataViewActionsOf(fn), onRetry: fn(), onCreate: fn(), onGrantTo: fn(), onAskDelete: fn() };

  const { Story } = defineMeta({
    title: 'Features/Roles/AzuosRoleDataView',
    component: RoleDataView,
    parameters: { layout: 'padded' },
  });
</script>

<!-- O padrão: quem usa, os números por módulo, os selos e as pessoas em cards. -->
<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<!-- A lista: a tabela que rola, com dar e tirar módulo no menu da linha. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', people.length) } }, state: SETTLED_DATA_VIEW, actions }} />

<!-- Quem não é Super Admin: só consulta. -->
<Story name="ReadOnly" args={{ data: { ...data, currentUser: { ...data.currentUser, role: 'manager' } }, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Loading" args={{ data: { ...data, people: [], visiblePeople: [] }, state: { ...SETTLED_DATA_VIEW, isLoading: true }, actions }} />

<Story name="Empty" args={{ data: { ...data, people: [], visiblePeople: [] }, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />

<!-- Caso limite: a busca escondeu todo mundo. -->
<Story name="FilteredOut" args={{ data: { ...data, people: [], visiblePeople: [] }, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: { ...data, people: [], visiblePeople: [] }, state: { ...SETTLED_DATA_VIEW, error: 'Só o super-admin lê os acessos.' }, actions }} />
