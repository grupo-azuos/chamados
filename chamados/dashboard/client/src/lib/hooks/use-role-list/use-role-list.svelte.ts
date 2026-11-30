import { type InternalRole } from '@template/shared/schemas/internal-role.schema';
import { type DirectoryUser } from '@template/shared/schemas/user.schema';

import {
  groupRolesByPerson,
  personRoleLabel,
} from '$lib/components/azuos-role-list-view/azuos-role-list-view.svelte';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { useRolesModel } from '$lib/hooks/use-roles/use-roles.svelte';
import { distinctValues } from '$lib/utils/data-view-filter.util';

import { roleDataViewConfig, type RoleRow } from './role-data-view.util';

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type RoleListView = Omit<DataViewData<RoleRow>, 'rows' | 'visibleRows'>;

export type RoleListModel = {
  data: {
    /** As pessoas que passaram nos recortes, cada uma com os módulos dela. */
    people: RoleRow[];
    /** O pedaço que vai para a tela: a página dos cards, ou o que a tabela já rolou. */
    visiblePeople: RoleRow[];
    /** Os papéis e quem liberou: as opções dos filtros. */
    roleLabels: string[];
    creators: string[];
    view: RoleListView;
    pendingDelete: InternalRole | null;
  };
  state: DataViewListState & {
    error: string | null;
    isDeleting: boolean;
    deleteError: string | null;
  };
  actions: DataViewActions & {
    onRetry: () => void;
    onAskDelete: (role: InternalRole) => void;
    onCancelDelete: () => void;
    onConfirmDelete: () => void;
  };
};

/** As pessoas da equipe, uma linha por pessoa, com o que o diretório sabe dela. */
export function roleRowsOf(
  roles: readonly InternalRole[],
  users: readonly DirectoryUser[],
): RoleRow[] {
  return groupRolesByPerson(roles).map((person) => {
    /* Pelo UUID, como o servidor: um e-mail antigo que hoje é de outra pessoa mostraria o nome e
       a foto dela numa linha que não é dela. */
    const user =
      users.find((candidate) => candidate.id.toLowerCase() === person.userId.toLowerCase()) ?? null;

    return {
      ...person,
      user,
      displayName: user?.name || person.userEmail || person.userId,
      roleLabel: personRoleLabel(user?.role),
      creators: distinctValues(person.roles.map((role) => role.createdBy)),
    };
  });
}

/**
 * OS ACESSOS POR MÓDULO na TELA DE DADOS do grupo (skill `ui-standards`): os acessos e o diretório
 * vêm do `useRolesModel` (o mesmo da ficha "Meu perfil"), juntados POR PESSOA, e a busca avançada, o
 * papel, quem liberou, os cards e os indicadores valem aqui (`useDataView`,
 * `role-data-view.util.ts`). Tirar módulo continua no `useRolesModel`.
 */
export function useRoleListModel(): RoleListModel {
  const roles = useRolesModel();
  const rows = $derived(roleRowsOf(roles.data.roles, roles.data.users));
  const dataView = useDataView(() => rows, roleDataViewConfig);

  return {
    get data() {
      const { rows: people, visibleRows, ...view } = dataView.data;

      return {
        people,
        visiblePeople: visibleRows,
        roleLabels: distinctValues(rows.map((row) => row.roleLabel)),
        creators: distinctValues(rows.flatMap((row) => row.creators)),
        view,
        pendingDelete: roles.data.pendingDelete,
      };
    },
    get state() {
      const all = roles.data.roles;

      return {
        ...dataViewListStateOf({
          query: {
            isPending: roles.state.isLoading,
            isSuccess: !roles.state.isLoading && !roles.state.error,
            isRefetching: roles.state.isRefetching,
            data: { items: all, total: all.length },
          },
          filteredCount: dataView.data.rows.length,
          hasFilter: dataView.state.hasFilter,
        }),
        error: roles.state.error,
        isDeleting: roles.state.isDeleting,
        deleteError: roles.state.deleteError,
      };
    },
    actions: {
      ...dataView.actions,
      onRetry: roles.actions.onRetry,
      onAskDelete: roles.actions.onAskDelete,
      onCancelDelete: roles.actions.onCancelDelete,
      onConfirmDelete: roles.actions.onConfirmDelete,
    },
  };
}
