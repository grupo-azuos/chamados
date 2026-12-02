import { createPublicKey, type JsonWebKey, type KeyObject, verify } from 'node:crypto';

import { z } from 'zod';

/**
 * O TOKEN DE MÁQUINA do admin-console — o único jeito de entrar numa rota `/api/v1/internal/*`.
 *
 * É um JWT curto (no máximo 5 minutos), assinado em EdDSA (Ed25519) pelo admin-console e
 * conferido pelas chaves PÚBLICAS dele (`<ADMIN_CONSOLE_URL>/api/oauth2/jwks`). Nada de segredo
 * guardado aqui: quem não tem a chave privada do admin-console não consegue fabricar um.
 *
 * A conferência é feita com o `node:crypto`, sem biblioteca: no MVP o `jose` é bloqueado
 * (`protected-auth-deps.txt`), e o pouco que esta conferência precisa — uma assinatura Ed25519 e
 * meia dúzia de claims — cabe aqui, coberto por teste. Quando o sistema promovido já tiver o
 * `jose` (avisos da shared-api), esta conferência continua valendo: as duas dizem o mesmo.
 *
 * Toda falha é a MESMA recusa (`MachineTokenError`), sem dizer qual parte errou: contar a quem
 * tenta que "a assinatura passou, só a audiência está errada" é ensinar o caminho.
 */
export class MachineTokenError extends Error {}

/** Folga de relógio entre os dois servidores. */
const CLOCK_TOLERANCE_SECONDS = 5;

/** O admin-console emite por 5 minutos; um token mais longo não é dele. */
const MAX_TOKEN_AGE_SECONDS = 300;

const headerSchema = z.object({ alg: z.literal('EdDSA'), kid: z.string().min(1).optional() });

const claimsSchema = z
  .object({
    iss: z.string(),
    aud: z.union([z.string(), z.array(z.string())]),
    sub: z.string().regex(/^(system|app):[a-z0-9]+(?:-[a-z0-9]+)*$/),
    client_id: z.string(),
    scope: z.string(),
    jti: z.string().min(1),
    iat: z.number().int(),
    exp: z.number().int(),
  })
  .refine((claims) => claims.sub === claims.client_id);

export type MachineClaims = z.infer<typeof claimsSchema>;

/** De onde vêm as chaves públicas: o `kid` do token escolhe; sem `kid`, todas as Ed25519. */
export type MachineKeyResolver = (kid: string | undefined) => Promise<KeyObject[]>;

export type MachineJwtExpectation = {
  /** A origem do admin-console (`ADMIN_CONSOLE_URL`): o `iss` tem de ser exatamente ela. */
  issuer: string;
  /** Quem este token tem de ter como destino: `system:<slug deste sistema>`. */
  audience: string;
};

export async function verifyMachineJwt(
  token: string,
  keys: MachineKeyResolver,
  expected: MachineJwtExpectation,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<MachineClaims> {
  const [encodedHeader, encodedPayload, encodedSignature, ...rest] = token.split('.');
  if (!encodedHeader || !encodedPayload || !encodedSignature || rest.length > 0) refuse();

  const header = headerSchema.safeParse(decodeJson(encodedHeader));
  if (!header.success) refuse();

  const signed = Buffer.from(`${encodedHeader}.${encodedPayload}`);
  const signature = Buffer.from(encodedSignature, 'base64url');
  const candidates = await keys(header.data.kid);
  if (!candidates.some((key) => safeVerify(signed, key, signature))) refuse();

  const parsed = claimsSchema.safeParse(decodeJson(encodedPayload));
  if (!parsed.success) refuse();
  assertClaims(parsed.data, expected, nowSeconds);

  return parsed.data;
}

function assertClaims(claims: MachineClaims, expected: MachineJwtExpectation, now: number): void {
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== new URL(expected.issuer).origin) refuse();
  if (!audiences.includes(expected.audience)) refuse();
  if (claims.exp <= now - CLOCK_TOLERANCE_SECONDS) refuse();
  if (claims.iat > now + CLOCK_TOLERANCE_SECONDS) refuse();
  if (now - claims.iat > MAX_TOKEN_AGE_SECONDS + CLOCK_TOLERANCE_SECONDS) refuse();
  if (claims.exp - claims.iat > MAX_TOKEN_AGE_SECONDS) refuse();
}

function refuse(): never {
  throw new MachineTokenError('Machine token refused');
}

function decodeJson(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function safeVerify(data: Buffer, key: KeyObject, signature: Buffer): boolean {
  try {
    return verify(null, data, key, signature);
  } catch {
    return false;
  }
}

const jwksSchema = z.object({
  keys: z.array(
    z.looseObject({ kty: z.string(), crv: z.string().optional(), kid: z.string().optional() }),
  ),
});

/** Quanto tempo as chaves ficam lembradas, e o intervalo mínimo entre duas buscas. */
const JWKS_CACHE_MS = 300_000;
const JWKS_COOLDOWN_MS = 30_000;

/**
 * As chaves do emissor CONFIGURADO, buscadas no JWKS dele — nunca de `jku`/`x5u` que viessem no
 * token: aceitar o endereço da chave de quem chama é deixar o falsificador trazer a própria.
 *
 * Ficam 5 minutos na memória. Um `kid` desconhecido força uma busca nova (o admin-console
 * trocou a chave), mas no máximo uma a cada 30 segundos, para um token inventado não virar um
 * jeito de martelar o admin-console.
 */
export function issuerKeys(base: string, timeoutMs: number): MachineKeyResolver {
  const url = new URL('/api/oauth2/jwks', base);
  let cached: { keys: Array<{ kid?: string; key: KeyObject }>; at: number } | null = null;

  async function load(): Promise<Array<{ kid?: string; key: KeyObject }>> {
    const response = await fetch(url, {
      redirect: 'error',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) refuse();
    const jwks = jwksSchema.safeParse(await response.json().catch(() => null));
    if (!jwks.success) refuse();

    return jwks.data.keys
      .filter((jwk) => jwk.kty === 'OKP' && jwk.crv === 'Ed25519')
      .map((jwk) => ({
        kid: jwk.kid,
        key: createPublicKey({ key: jwk as JsonWebKey, format: 'jwk' }),
      }));
  }

  return async (kid) => {
    const age = cached ? Date.now() - cached.at : Infinity;
    const knowsKid = !kid || cached?.keys.some((entry) => entry.kid === kid);
    if (age > JWKS_CACHE_MS || (!knowsKid && age > JWKS_COOLDOWN_MS)) {
      cached = { keys: await load(), at: Date.now() };
    }

    return (cached?.keys ?? [])
      .filter((entry) => !kid || entry.kid === kid)
      .map((entry) => entry.key);
  };
}
