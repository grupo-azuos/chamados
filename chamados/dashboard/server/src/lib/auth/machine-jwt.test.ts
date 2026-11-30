import { generateKeyPairSync, type KeyObject, sign } from 'node:crypto';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { issuerKeys, MachineTokenError, verifyMachineJwt } from './machine-jwt';

const ISSUER = 'https://admin.example.test';
const AUDIENCE = 'system:chamados';
const NOW = 1_800_000_000;

const pair = generateKeyPairSync('ed25519');
const foreign = generateKeyPairSync('ed25519');
const keys = async () => [pair.publicKey];

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function token(
  overrides: Record<string, unknown> = {},
  options: { header?: Record<string, unknown>; key?: KeyObject } = {},
): string {
  const header = encode({ alg: 'EdDSA', kid: 'current', ...options.header });
  const payload = encode({
    iss: ISSUER,
    aud: AUDIENCE,
    sub: 'app:admin-console',
    client_id: 'app:admin-console',
    scope: 'read',
    jti: 'unique',
    iat: NOW,
    exp: NOW + 300,
    ...overrides,
  });
  const signature = sign(null, Buffer.from(`${header}.${payload}`), options.key ?? pair.privateKey);

  return `${header}.${payload}.${signature.toString('base64url')}`;
}

const expected = { issuer: `${ISSUER}/`, audience: AUDIENCE };

afterEach(() => vi.unstubAllGlobals());

describe('verifyMachineJwt', () => {
  // feliz
  it('accepts a short lived EdDSA token from the admin-console for this system', async () => {
    await expect(verifyMachineJwt(token(), keys, expected, NOW + 10)).resolves.toMatchObject({
      sub: 'app:admin-console',
      scope: 'read',
    });
    await expect(
      verifyMachineJwt(token({ aud: ['other', AUDIENCE] }), keys, expected, NOW),
    ).resolves.toBeDefined();
  });

  // triste
  it.each([
    { iss: 'https://attacker.example.test' },
    { aud: 'system:paralegal' },
    { exp: NOW - 60 },
    { iat: NOW + 60, exp: NOW + 120 },
    { exp: NOW + 3600 },
    { client_id: 'app:other' },
    { sub: 'user:admin', client_id: 'user:admin' },
  ])('refuses invalid claims %j', async (overrides) => {
    await expect(verifyMachineJwt(token(overrides), keys, expected, NOW)).rejects.toThrow(
      MachineTokenError,
    );
  });

  // triste
  it('refuses a forged signature, another algorithm and what is not a JWT', async () => {
    const forged = token({}, { key: foreign.privateKey });
    const otherAlg = token({}, { header: { alg: 'HS256' } });

    for (const raw of [forged, otherAlg, 'uma_admin-console_secret', 'e30.e30.', 'a.b.c.d']) {
      await expect(verifyMachineJwt(raw, keys, expected, NOW)).rejects.toThrow(MachineTokenError);
    }
  });
});

describe('issuerKeys', () => {
  function jwksResponse(kid: string, publicKey: KeyObject) {
    return new Response(
      JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid, alg: 'EdDSA' }] }),
    );
  }

  // feliz
  it('reads the keys from the configured issuer JWKS and remembers them', async () => {
    const fetchMock = vi.fn(async () => jwksResponse('current', pair.publicKey));
    vi.stubGlobal('fetch', fetchMock);
    const resolver = issuerKeys(ISSUER, 1000);

    await expect(verifyMachineJwt(token(), resolver, expected, NOW)).resolves.toBeDefined();
    await expect(verifyMachineJwt(token(), resolver, expected, NOW)).resolves.toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe(`${ISSUER}/api/oauth2/jwks`);
  });

  // triste
  it('refuses when the JWKS is down or only holds another key', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('down', { status: 503 })),
    );
    await expect(
      verifyMachineJwt(token(), issuerKeys(ISSUER, 1000), expected, NOW),
    ).rejects.toThrow(MachineTokenError);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jwksResponse('current', foreign.publicKey)),
    );
    await expect(
      verifyMachineJwt(token(), issuerKeys(ISSUER, 1000), expected, NOW),
    ).rejects.toThrow(MachineTokenError);
  });
});
