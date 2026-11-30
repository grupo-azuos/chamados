import { type Request, type Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { type Env } from '../config/env.schema';
import { AuthenticationMiddleware, INTERNAL_PATH_PREFIX } from './authentication.middleware';
import { MOCK_IDENTITY, type IdentityProvider } from './identity.provider';
import { type RequestUser } from './request-user.type';

const HEADERS = {
  'x-forwarded-user-id': '11111111-1111-4111-8111-111111111111',
  'x-forwarded-user-email': 'ana@empresa.com.br',
  'x-forwarded-user-name': 'Ana Souza',
  'x-forwarded-user-role': 'admin',
};

function setup(env: Partial<Env>) {
  const resolve = vi.fn(async (forwarded: { id: string; email: string; name: string }) => ({
    id: forwarded.id,
    email: forwarded.email,
    name: forwarded.name,
    role: 'user' as const,
  }));
  const middleware = new AuthenticationMiddleware(
    { resolve } as unknown as IdentityProvider,
    { NODE_ENV: 'development', ...env } as Env,
  );

  async function run(
    headers: Record<string, string>,
    originalUrl = '/api/v1/tickets',
  ): Promise<RequestUser | undefined> {
    const request = { headers, originalUrl } as unknown as Request & { user?: RequestUser };
    await middleware.use(request, {} as Response, vi.fn());

    return request.user;
  }

  return { run, resolve };
}

describe('AuthenticationMiddleware', () => {
  // feliz
  it('identifies the person the admin-console forwarded', async () => {
    const { run } = setup({ USER_MOCK: 'false' });

    expect((await run(HEADERS))?.email).toBe('ana@empresa.com.br');
  });

  it('uses the development person only when there is no proxy and the mock is on', async () => {
    const { run } = setup({ USER_MOCK: 'true' });

    expect((await run({}))?.email).toBe(MOCK_IDENTITY.email);
  });

  // triste
  /* Em produção, sem cabeçalho é quem chegou à API sem passar pelo proxy: ninguém. */
  it('leaves the request anonymous without headers when the mock is off', async () => {
    const { run, resolve } = setup({ NODE_ENV: 'production' });

    expect(await run({})).toBeUndefined();
    expect(resolve).not.toHaveBeenCalled();
  });

  /* O furo mais caro: cabeçalho pela metade NUNCA é completado com a pessoa de desenvolvimento. */
  it('never completes a half forwarded identity with the development person', async () => {
    const { run, resolve } = setup({ USER_MOCK: 'true' });
    const { 'x-forwarded-user-role': _role, ...partial } = HEADERS;

    expect(await run(partial)).toBeUndefined();
    expect(resolve).not.toHaveBeenCalled();
  });

  describe('the admin-console machine routes', () => {
    // feliz
    it('lets /api/v1/internal/* through without a person, not even the mock or sent headers', async () => {
      const { run, resolve } = setup({ USER_MOCK: 'true' });

      expect(await run(HEADERS, `${INTERNAL_PATH_PREFIX}notification-catalog?x=1`)).toBeUndefined();
      expect(await run({}, `${INTERNAL_PATH_PREFIX}notification-catalog`)).toBeUndefined();
      expect(resolve).not.toHaveBeenCalled();
    });

    // triste
    it('does not exempt look-alike paths that could land on another route', async () => {
      const { run } = setup({ USER_MOCK: 'true' });
      const paths = [
        '/api/v1/internal',
        '/api/v1/internal/../tickets',
        '/api/v1/internal/%2e%2e/tickets',
        '/api/v1/internal//tickets',
        '/api/v1/internals/catalog',
      ];

      for (const path of paths) {
        expect((await run({}, path))?.email).toBe(MOCK_IDENTITY.email);
      }
    });
  });
});
