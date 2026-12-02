/**
 * A PÁGINA ATUAL DA GRADE DE CARDS — lembrada na aba (`sessionStorage`) por tela e por pessoa.
 *
 * Quando a pessoa muda para a página 3 dos cards, abre um registro e clica em "Voltar", a rota da
 * lista monta de novo; sem esta memória, ela caía na página 1 toda vez. Fica na `sessionStorage`
 * (como a pilha do "Voltar") para sobreviver ao ir e voltar e ao F5, e começar limpa numa aba nova.
 *
 * Tudo aqui é defensivo: `sessionStorage` lança em janela privada ou com armazenamento bloqueado,
 * e o conteúdo pode estar corrompido ou ser de outra versão. Em qualquer um desses casos, a tela
 * volta à página 1 sem quebrar.
 */

/** Sobe quando o formato do objeto salvo mudar; versão diferente é descartada, não migrada. */
export const CARD_PAGE_STORAGE_VERSION = 1;

type StoredCardPages = {
  version: number;
  screens: Record<string, unknown>;
};

export function cardPageStorageKey(userId: string | undefined): string {
  return `azuos:card-page:v${CARD_PAGE_STORAGE_VERSION}:${userId || 'anonymous'}`;
}

/** A página salva para a tela (sempre inteiro >= 1), ou 1 quando não há preferência válida. */
export function loadCardPage(userId: string | undefined, screen: string): number {
  if (!screen) return 1;
  const stored = readStored(userId);

  return parseStoredPage(stored?.screens[screen]);
}

export function saveCardPage(userId: string | undefined, screen: string, page: number): void {
  if (!screen) return;
  const normalized = Number.isFinite(page) ? Math.floor(page) : 1;
  if (normalized <= 1) {
    clearCardPage(userId, screen);
    return;
  }

  const stored = readStored(userId) ?? emptyStored();
  writeStored(userId, { ...stored, screens: { ...stored.screens, [screen]: normalized } });
}

/** Remove só a página desta tela (ex.: ao trocar um filtro, que sempre volta à página 1). */
export function clearCardPage(userId: string | undefined, screen: string): void {
  if (!screen) return;
  const stored = readStored(userId);
  if (!stored || !(screen in stored.screens)) return;

  const { [screen]: _removed, ...rest } = stored.screens;
  writeStored(userId, { ...stored, screens: rest });
}

function parseStoredPage(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) return 1;

  return value;
}

function emptyStored(): StoredCardPages {
  return { version: CARD_PAGE_STORAGE_VERSION, screens: {} };
}

function readStored(userId: string | undefined): StoredCardPages | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.sessionStorage.getItem(cardPageStorageKey(userId));

    return raw === null ? null : toStored(JSON.parse(raw));
  } catch {
    return null;
  }
}

function toStored(parsed: unknown): StoredCardPages | null {
  if (typeof parsed !== 'object' || parsed === null) return null;

  const { version, screens } = parsed as Partial<StoredCardPages>;

  if (version !== CARD_PAGE_STORAGE_VERSION) return null;
  if (typeof screens !== 'object' || screens === null || Array.isArray(screens)) return null;

  return { version, screens };
}

function writeStored(userId: string | undefined, stored: StoredCardPages): void {
  if (typeof window === 'undefined') return;

  try {
    window.sessionStorage.setItem(cardPageStorageKey(userId), JSON.stringify(stored));
  } catch {
    /* Armazenamento bloqueado (aba anônima, cota cheia): a página vale só enquanto montada. */
  }
}
