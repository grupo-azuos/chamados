import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  cardPageStorageKey,
  clearCardPage,
  loadCardPage,
  saveCardPage,
} from './card-page-storage.util';

const USER = '00000000-0000-4000-8000-000000000001';
const OTHER_USER = '00000000-0000-4000-8000-000000000002';

afterEach(() => {
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('card page storage', () => {
  // feliz
  it('keeps one page per screen and per person in sessionStorage', () => {
    saveCardPage(USER, 'infra-tickets-data', 3);
    saveCardPage(USER, '/system/projects', 2);

    expect(loadCardPage(USER, 'infra-tickets-data')).toBe(3);
    expect(loadCardPage(USER, '/system/projects')).toBe(2);
    expect(loadCardPage(OTHER_USER, 'infra-tickets-data')).toBe(1);
  });

  // feliz
  it('clears only the requested screen and treats saving page 1 as clearing it', () => {
    saveCardPage(USER, 'infra-tickets-data', 4);
    saveCardPage(USER, 'computers', 2);

    saveCardPage(USER, 'infra-tickets-data', 1);

    expect(loadCardPage(USER, 'infra-tickets-data')).toBe(1);
    expect(loadCardPage(USER, 'computers')).toBe(2);

    clearCardPage(USER, 'computers');
    expect(loadCardPage(USER, 'computers')).toBe(1);
  });

  // feliz
  it('still remembers the page when userId is absent (anonymous fallback)', () => {
    saveCardPage(undefined, '/support/systems', 2);

    expect(loadCardPage(undefined, '/support/systems')).toBe(2);
  });

  // triste
  it('returns page 1 when stored JSON is broken, outdated, or contains an invalid page value', () => {
    window.sessionStorage.setItem(cardPageStorageKey(USER), '{broken');
    expect(loadCardPage(USER, 'computers')).toBe(1);

    window.sessionStorage.setItem(
      cardPageStorageKey(USER),
      JSON.stringify({ version: 99, screens: { computers: 3 } }),
    );
    expect(loadCardPage(USER, 'computers')).toBe(1);

    window.sessionStorage.setItem(
      cardPageStorageKey(USER),
      JSON.stringify({ version: 1, screens: { computers: 0, tickets: '3', parts: 2.5 } }),
    );
    expect(loadCardPage(USER, 'computers')).toBe(1);
    expect(loadCardPage(USER, 'tickets')).toBe(1);
    expect(loadCardPage(USER, 'parts')).toBe(1);
  });

  // triste
  it('ignores empty screen keys and survives storage errors', () => {
    saveCardPage(USER, '', 3);
    expect(loadCardPage(USER, '')).toBe(1);

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => saveCardPage(USER, 'computers', 3)).not.toThrow();

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(loadCardPage(USER, 'computers')).toBe(1);
  });
});
