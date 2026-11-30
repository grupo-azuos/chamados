vi.mock('./machine-jwt', () => ({
  issuerKeys: vi.fn().mockReturnValue('keys'),
  verifyMachineJwt: vi.fn(),
}));
import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdminConsoleMachineGuard, systemAudience } from './admin-console-machine.guard';
import { verifyMachineJwt } from './machine-jwt';

const env = {
  ADMIN_CONSOLE_URL: 'https://admin.example.test',
  ADMIN_CONSOLE_TIMEOUT_MS: 4000,
  APP_NAME: 'paralegal',
};

function contextWith(headers: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

function claims(sub: string, scope: string) {
  vi.mocked(verifyMachineJwt).mockResolvedValue({ sub, scope } as Awaited<
    ReturnType<typeof verifyMachineJwt>
  >);
}

const bearer = contextWith({ authorization: 'Bearer jwt' });

afterEach(() => vi.mocked(verifyMachineJwt).mockReset());

describe('AdminConsoleMachineGuard', () => {
  // feliz
  it('lets the admin-console in with a read token issued to this system', async () => {
    claims('app:admin-console', 'read write');

    await expect(new AdminConsoleMachineGuard(env).canActivate(bearer)).resolves.toBe(true);
    expect(verifyMachineJwt).toHaveBeenCalledWith('jwt', 'keys', {
      issuer: env.ADMIN_CONSOLE_URL,
      audience: 'system:paralegal',
    });
    expect(systemAudience('gestao-rh')).toBe('system:gestao-rh');
  });

  // triste
  it('refuses a request without token, and a token that is not Bearer', async () => {
    claims('app:admin-console', 'read');
    const guard = new AdminConsoleMachineGuard(env);

    await expect(guard.canActivate(contextWith({}))).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(contextWith({ authorization: 'Basic abc' }))).rejects.toThrow(
      UnauthorizedException,
    );
    expect(verifyMachineJwt).not.toHaveBeenCalled();
  });

  // triste
  it('refuses another caller and a token without read', async () => {
    const guard = new AdminConsoleMachineGuard(env);

    claims('app:shared-api', 'read');
    await expect(guard.canActivate(bearer)).rejects.toThrow(UnauthorizedException);
    claims('app:admin-console', 'write');
    await expect(guard.canActivate(bearer)).rejects.toThrow(UnauthorizedException);
  });

  // triste
  it('refuses a token the check rejects (wrong audience, wrong signature, expired)', async () => {
    vi.mocked(verifyMachineJwt).mockRejectedValue(new Error('refused'));

    await expect(new AdminConsoleMachineGuard(env).canActivate(bearer)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  // triste
  it('refuses everything while the admin-console address is not configured', async () => {
    claims('app:admin-console', 'read');

    await expect(
      new AdminConsoleMachineGuard({ ...env, ADMIN_CONSOLE_URL: undefined }).canActivate(bearer),
    ).rejects.toThrow(UnauthorizedException);
  });
});
