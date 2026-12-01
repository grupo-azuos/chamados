import { afterEach, describe, expect, it } from 'vitest';

import {
  normalizePersonName,
  personDisplayNameOf,
  personIdByEmail,
  personPhotoOf,
  setPeopleDirectory,
} from './people-directory.svelte';

afterEach(() => setPeopleDirectory([]));

describe('people directory', () => {
  // feliz
  it('finds the photo by id, and by the name when the record kept only the name', () => {
    setPeopleDirectory([{ id: 'wq', name: 'Wellington Queiroz', avatarUrl: 'https://cdn/wq.png' }]);

    expect(personPhotoOf({ id: 'wq' })).toBe('https://cdn/wq.png');
    expect(personPhotoOf({ name: '  wellington   QUEIROZ ' })).toBe('https://cdn/wq.png');
  });

  // feliz
  /* O registro que guardou o login (e-mail) no lugar do id também acha a foto, o nome e o id. */
  it('finds photo, display name and id by e-mail, also when the name is the e-mail', () => {
    setPeopleDirectory([
      {
        id: 'gs',
        name: 'Guilherme Siqueira',
        email: 'GS@azuos.com.br',
        avatarUrl: 'https://cdn/gs.png',
      },
    ]);

    expect(personPhotoOf({ email: ' gs@azuos.com.br ' })).toBe('https://cdn/gs.png');
    expect(personPhotoOf({ name: 'gs@azuos.com.br' })).toBe('https://cdn/gs.png');
    expect(personDisplayNameOf({ email: 'gs@azuos.com.br' })).toBe('Guilherme Siqueira');
    expect(personDisplayNameOf({ name: 'GS@azuos.com.br' })).toBe('Guilherme Siqueira');
    expect(personIdByEmail('gs@azuos.com.br')).toBe('gs');
  });

  // triste
  it('gives no photo and keeps the fallback label for someone unknown or without a photo', () => {
    setPeopleDirectory([{ id: 'ana', name: 'Ana', email: 'ana@azuos.com.br', avatarUrl: null }]);

    expect(personPhotoOf({ id: 'ana', name: 'Ana' })).toBeNull();
    expect(personPhotoOf({ id: 'x', name: 'Ninguém' })).toBeNull();
    expect(personDisplayNameOf({ name: 'ana@azuos.com.br' })).toBe('Ana');
    expect(personDisplayNameOf({ name: 'externo@empresa.com' })).toBe('externo@empresa.com');
    expect(personIdByEmail('externo@empresa.com')).toBeNull();
    expect(normalizePersonName('Ângela  Souza')).toBe('angela souza');
  });
});
