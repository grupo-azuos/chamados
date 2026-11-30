import { generateKeyPairSync, type KeyObject, sign } from 'node:crypto';

import { type INestApplication } from '@nestjs/common';
import { publishedNotificationCatalogSchema } from '@template/shared/schemas/notification-catalog.schema';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { asAna, createE2eApp, type E2eApp } from './support/e2e-app.util';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

const ADMIN_CONSOLE = 'https://admin.example.test';
const PATH = '/api/v1/internal/notification-catalog';

const pair = generateKeyPairSync('ed25519');
const foreign = generateKeyPairSync('ed25519');

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** Um token como o admin-console emite: EdDSA, 5 minutos, para `system:<APP_NAME>`. */
function machineToken(overrides: Record<string, unknown> = {}, key: KeyObject = pair.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'EdDSA', kid: 'current' });
  const payload = encode({
    iss: ADMIN_CONSOLE,
    aud: 'system:chamados',
    sub: 'app:admin-console',
    client_id: 'app:admin-console',
    scope: 'read',
    jti: `e2e-${Math.random()}`,
    iat: now,
    exp: now + 300,
    ...overrides,
  });
  const signature = sign(null, Buffer.from(`${header}.${payload}`), key).toString('base64url');

  return `${header}.${payload}.${signature}`;
}

/**
 * A rota de máquina de ponta a ponta: o middleware a deixa passar sem pessoa, o `RolesGuard`
 * global não pede pessoa (`@Public()`), o guard de máquina confere o token pelo JWKS do
 * admin-console (aqui, um `fetch` de mentira só para esse endereço) e a resposta sai no formato
 * que o admin-console confere.
 *
 * Sem `TEST_DATABASE_URL` a suíte é pulada, como as outras: a API inteira sobe contra o banco.
 */
describe.skipIf(!testDatabaseUrl)('Notification catalog API (e2e)', () => {
  let started: E2eApp;
  let app: INestApplication;

  beforeAll(async () => {
    process.env.ADMIN_CONSOLE_URL = ADMIN_CONSOLE;
    process.env.APP_NAME = 'chamados';
    const jwk = { ...pair.publicKey.export({ format: 'jwk' }), kid: 'current', alg: 'EdDSA' };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL | string) =>
        String(url) === `${ADMIN_CONSOLE}/api/oauth2/jwks`
          ? new Response(JSON.stringify({ keys: [jwk] }))
          : new Response('not found', { status: 404 }),
      ),
    );

    started = await createE2eApp(testDatabaseUrl as string);
    app = started.app;
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllGlobals();
    delete process.env.ADMIN_CONSOLE_URL;
    delete process.env.APP_NAME;
  });

  // feliz
  it('answers the catalog to the admin-console machine token', async () => {
    const response = await request(app.getHttpServer())
      .get(PATH)
      .set('Authorization', `Bearer ${machineToken()}`)
      .expect(200);

    expect(publishedNotificationCatalogSchema.safeParse(response.body).success).toBe(true);
    expect(response.body.data.events).toContainEqual(
      expect.objectContaining({ key: 'ticket.opened', severity: 'important' }),
    );
  });

  // triste
  it('refuses with 401 without token, even with a person identity sent along', async () => {
    await request(app.getHttpServer()).get(PATH).expect(401);
    await request(app.getHttpServer()).get(PATH).set(asAna()).expect(401);
  });

  // triste
  it('refuses with 401 a token for another system, another caller or a forged signature', async () => {
    for (const token of [
      machineToken({ aud: 'system:paralegal' }),
      machineToken({ sub: 'app:shared-api', client_id: 'app:shared-api' }),
      machineToken({}, foreign.privateKey),
    ]) {
      await request(app.getHttpServer())
        .get(PATH)
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    }
  });
});
