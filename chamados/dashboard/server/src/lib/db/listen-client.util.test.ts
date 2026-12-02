import { describe, expect, it } from 'vitest';

import { openListenClient } from './listen-client.util';

describe('openListenClient', () => {
  // feliz
  it('builds a dedicated client for the configured database, without connecting yet', () => {
    const client = openListenClient('postgres://u:p@banco.exemplo:5432/chamados');

    expect(client.database).toBe('chamados');
    expect(client.host).toBe('banco.exemplo');
  });

  // triste
  it('does not open a connection on creation', () => {
    const client = openListenClient('postgres://u:p@127.0.0.1:1/nenhum');

    expect((client as unknown as { _connected: boolean })._connected).toBe(false);
  });
});
