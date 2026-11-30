import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { type Env } from '../config/env.schema';
import { ENV } from '../config/env.token';
import { issuerKeys, type MachineKeyResolver, verifyMachineJwt } from './machine-jwt';

/** Quem chama as rotas internas: o admin-console, e mais ninguém. */
export const ADMIN_CONSOLE_CALLER = 'app:admin-console';

/** Para quem o token tem de ter sido emitido: `system:<slug>`, o slug é o `APP_NAME`. */
export function systemAudience(appName: string): string {
  return `system:${appName}`;
}

type MachineEnv = Pick<Env, 'ADMIN_CONSOLE_URL' | 'ADMIN_CONSOLE_TIMEOUT_MS' | 'APP_NAME'>;

/**
 * A TRAVA DAS ROTAS `/api/v1/internal/*` — o guard canônico de máquina do Grupo Azuos.
 *
 * Essas rotas não têm pessoa: o middleware de `lib/auth` e o gateway as deixam passar sem a
 * identidade encaminhada, e por isso a ÚNICA porta delas é este guard. Toda rota interna leva
 * `@UseGuards(AdminConsoleMachineGuard)`; rota interna sem ele está aberta para a internet.
 *
 * Confere o JWT do admin-console (EdDSA, pelo JWKS dele): emitido por `ADMIN_CONSOLE_URL`, para
 * `system:<APP_NAME>`, por `app:admin-console`, com o escopo `read`. Nada de variável nova: a
 * origem e o slug são os que o app já tem. Sem `ADMIN_CONSOLE_URL` (o MVP local), recusa tudo.
 *
 * A identidade de máquina NUNCA vira pessoa: a requisição segue sem `user`, e nenhuma rota
 * interna grava autoria.
 */
@Injectable()
export class AdminConsoleMachineGuard implements CanActivate {
  private readonly keys: MachineKeyResolver | null;

  constructor(@Inject(ENV) private readonly env: MachineEnv) {
    this.keys = env.ADMIN_CONSOLE_URL
      ? issuerKeys(env.ADMIN_CONSOLE_URL, env.ADMIN_CONSOLE_TIMEOUT_MS)
      : null;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ headers: { authorization?: unknown } }>();
    const authorization = request.headers.authorization;
    const token =
      typeof authorization === 'string' ? /^Bearer (\S+)$/.exec(authorization)?.[1] : undefined;

    try {
      if (!token || !this.keys || !this.env.ADMIN_CONSOLE_URL) throw new Error('No credentials');
      const claims = await verifyMachineJwt(token, this.keys, {
        issuer: this.env.ADMIN_CONSOLE_URL,
        audience: systemAudience(this.env.APP_NAME),
      });
      if (claims.sub !== ADMIN_CONSOLE_CALLER) throw new Error('Caller refused');
      if (!claims.scope.split(' ').includes('read')) throw new Error('Scope refused');

      return true;
    } catch {
      // Uma recusa só, sem dizer qual parte errou (ver `machine-jwt.ts`).
      throw new UnauthorizedException('Esta rota é só para o admin-console.');
    }
  }
}
