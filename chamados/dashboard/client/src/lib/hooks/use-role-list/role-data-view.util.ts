import { ROLE_CONTEXT_LABELS, type DirectoryUser } from '@template/shared/schemas/user.schema';
import { type InternalRole } from '@template/shared/schemas/internal-role.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DOS ACESSOS POR MÓDULO — uma linha por PESSOA (os módulos dela
 * juntos), o que a busca olha, os quatro cards (um por módulo e quem tem os três), os outros
 * indicadores, o papel em destaque e quem liberou no painel. Tudo sai do que o acesso e o diretório
 * JÁ TÊM.
 *
 * Regra pura: o teste confere cada recorte.
 */

/** Uma pessoa da equipe com os módulos dela e o que o diretório sabe dela. */
export type RoleRow = {
  userId: string;
  userEmail: string | null;
  roles: InternalRole[];
  /** A pessoa no diretório, pelo id — sem ela, a pessoa saiu do diretório. */
  user: DirectoryUser | null;
  /** O nome que a tela mostra: o do diretório, o e-mail ou o id. */
  displayName: string;
  /** O papel da pessoa no sistema, em palavras (Administrador, Gestor, Usuário). */
  roleLabel: string;
  /** Quem liberou os módulos, sem repetir. */
  creators: string[];
};

/** Os campos da busca: nome, e-mail, id, papel, módulos e quem liberou. */
export function roleSearchFields(row: RoleRow): string[] {
  return [
    row.displayName,
    row.userEmail ?? '',
    row.userId,
    row.roleLabel,
    ...row.roles.map((role) => ROLE_CONTEXT_LABELS[role.context]),
    ...row.creators,
  ];
}

function hasModule(row: RoleRow, context: InternalRole['context']): boolean {
  return row.roles.some((role) => role.context === context);
}

export const roleDataViewConfig: DataViewConfig<RoleRow> = {
  searchFieldsOf: roleSearchFields,
  cards: [
    { key: 'sistema', matches: (row) => hasModule(row, 'sistema') },
    { key: 'infra', matches: (row) => hasModule(row, 'infra') },
    { key: 'manutencao', matches: (row) => hasModule(row, 'manutencao') },
    { key: 'all', matches: (row) => row.roles.length >= 3 },
  ],
  indicators: [
    { key: 'single', matches: (row) => row.roles.length === 1 },
    { key: 'outside', matches: (row) => row.user === null },
  ],
  featuredFilter: {
    key: 'roleLabel',
    defaultValue: '',
    matches: (row, value) => row.roleLabel === value,
  },
  panelFilters: [
    { key: 'creator', defaultValue: '', matches: (row, value) => row.creators.includes(value) },
  ],
};
