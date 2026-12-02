import { Inject, Injectable } from '@nestjs/common';
import { TICKET_AREAS, type TicketArea } from '@template/shared/domain/ticket-catalog.util';
import { type TicketAssigneeOption } from '@template/shared/schemas/ticket.schema';
import { type DirectoryUser } from '@template/shared/schemas/user.schema';

import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { USER_DIRECTORY_PROVIDER } from '../../../lib/auth/user-directory.token';
import { withoutMockIdentity } from '../../../lib/auth/mock-identity.util';
import { type Env } from '../../../lib/config/env.schema';
import { ENV } from '../../../lib/config/env.token';
import { type InternalRoleRow } from '../../../lib/db/schema/internal-roles.schema';
import { RolesRepository } from '../../roles/repository/roles.repository';

const ADMIN_ROLE = 'admin';

/** Os papéis do admin-console que são da equipe: quem administra e quem gere. */
const STAFF_ROLES = new Set(['admin', 'owner', 'operations_manager', 'manager']);

/**
 * QUEM PODE SER O RESPONSÁVEL POR UM CHAMADO DE CADA ÁREA.
 *
 * Quem ATENDE aquela área: Administrador no admin-console com o módulo da área liberado, mais
 * os super-admins — que respondem pelas três. Admin de Infraestrutura não aparece num chamado
 * de Sistema, e Gestor da área também não: ele só consulta.
 *
 * O papel vem da lista do admin-console (quem tem acesso a este sistema); o módulo, de
 * `internal_roles`; o super-admin, de `super_admins` — a mesma combinação que a identidade de
 * quem está usando o sistema.
 */
@Injectable()
export class TicketAssigneesService {
  constructor(
    @Inject(USER_DIRECTORY_PROVIDER) private readonly directory: UserDirectoryProvider,
    private readonly roles: RolesRepository,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** As pessoas que atendem `area`, em ordem alfabética. */
  async listForArea(area: TicketArea): Promise<TicketAssigneeOption[]> {
    const [users, grants] = await Promise.all([this.directory.listUsers(), this.loadGrants()]);

    return users
      .filter((user) => !user.banned && areasOf(user, grants).includes(area))
      .map((user) => ({ id: user.id, name: displayName(user), avatarUrl: user.image ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  /**
   * A EQUIPE do sistema — quem pode ter feito um serviço (o "Quem fez" da manutenção): os
   * gestores e os administradores com algum módulo, e os super-admins. O usuário comum só abre
   * chamado, e não aparece.
   */
  async listStaff(): Promise<TicketAssigneeOption[]> {
    const [users, grants] = await Promise.all([this.directory.listUsers(), this.loadGrants()]);

    return users
      .filter((user) => !user.banned && isStaff(user, grants))
      .map((user) => ({ id: user.id, name: displayName(user), avatarUrl: user.image ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  /**
   * QUEM TEM ACESSO A UM MÓDULO deste sistema — o "Responsável" e os "Participantes" de uma tarefa
   * e o filtro de responsável: quem tem o módulo `area` liberado (em qualquer papel), mais os
   * super-admins, que entram nos três. Sem `area`, quem tem algum módulo. O diretório inteiro do
   * admin-console não serve aqui: a tarefa de Infraestrutura não é de quem nunca entra lá.
   */
  async listModuleMembers(area?: TicketArea): Promise<TicketAssigneeOption[]> {
    const [users, grants] = await Promise.all([this.directory.listUsers(), this.loadGrants()]);

    return users
      .filter((user) => !user.banned && hasModule(user, grants, area))
      .map((user) => ({ id: user.id, name: displayName(user), avatarUrl: user.image ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  /** A pessoa, SE ela atende `area`. Nulo é "não pode ser responsável por este chamado". */
  async resolve(area: TicketArea, userId: string): Promise<TicketAssigneeOption | null> {
    return (await this.listForArea(area)).find((option) => option.id === userId) ?? null;
  }

  /** As áreas que esta pessoa atende — vazio para quem não administra nenhuma. */
  async areasOf(userId: string): Promise<{ name: string; areas: TicketArea[] } | null> {
    const user = await this.directory.getUserById(userId);
    if (!user || user.banned) return null;

    return { name: displayName(user), areas: areasOf(user, await this.loadGrants()) };
  }

  private async loadGrants(): Promise<Grants> {
    const [modules, superAdmins] = await Promise.all([
      this.roles.list(),
      this.roles.listSuperAdmins(),
    ]);

    /* A pessoa de desenvolvimento não atende ninguém onde ela não pode entrar. */
    return {
      modules: withoutMockIdentity(modules, this.env),
      superAdmins: withoutMockIdentity(superAdmins, this.env),
    };
  }
}

type Grants = {
  modules: readonly InternalRoleRow[];
  superAdmins: readonly { userId: string | null; userEmail: string }[];
};

/**
 * A mesma regra da identidade (`identity.provider.ts`): conta o UUID. O e-mail só vale para o
 * super-admin que ainda não entrou nenhuma vez — a linha sem UUID, que o comando de promoção
 * cria. Assim um e-mail antigo, passado para outra pessoa, não faz dela responsável.
 */
function areasOf(user: DirectoryUser, grants: Grants): TicketArea[] {
  const email = user.email.toLowerCase();
  const isMineSuper = (row: { userId: string | null; userEmail: string }) =>
    row.userId === null ? row.userEmail.toLowerCase() === email : row.userId === user.id;

  if (grants.superAdmins.some(isMineSuper)) return [...TICKET_AREAS];
  if (user.role !== ADMIN_ROLE) return [];

  const own = grants.modules.filter((row) => row.userId === user.id);

  return TICKET_AREAS.filter((area) => own.some((row) => row.context === area));
}

/** Esta pessoa é super-admin — pelo UUID, ou pelo e-mail na linha que ainda não tem UUID. */
function isSuperAdmin(user: DirectoryUser, grants: Grants): boolean {
  const email = user.email.toLowerCase();

  return grants.superAdmins.some((row) =>
    row.userId === null ? row.userEmail.toLowerCase() === email : row.userId === user.id,
  );
}

/** Tem o módulo `area` liberado (ou algum, sem `area`), em qualquer papel; o super-admin sempre. */
function hasModule(user: DirectoryUser, grants: Grants, area?: TicketArea): boolean {
  if (isSuperAdmin(user, grants)) return true;

  return grants.modules.some((row) => row.userId === user.id && (!area || row.context === area));
}

/** Gestor (e dono e gestor da operação) ou administrador com módulo; o super-admin sempre. */
function isStaff(user: DirectoryUser, grants: Grants): boolean {
  const email = user.email.toLowerCase();
  const isSuper = grants.superAdmins.some((row) =>
    row.userId === null ? row.userEmail.toLowerCase() === email : row.userId === user.id,
  );
  if (isSuper) return true;
  if (!user.role || !STAFF_ROLES.has(user.role)) return false;

  return grants.modules.some((row) => row.userId === user.id);
}

function displayName(user: DirectoryUser): string {
  return user.name.trim() || user.email;
}
