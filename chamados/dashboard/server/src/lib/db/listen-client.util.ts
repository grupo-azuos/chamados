import { Client } from 'pg';

import { connectionOptions } from './connection-options.util';

/** A conexão que fica presa ouvindo um canal do Postgres (`LISTEN`). */
export type ListenClient = Client;

/**
 * Uma conexão PRÓPRIA para `LISTEN`, fora do pool: o `LISTEN` prende a conexão enquanto ouve, e
 * uma do pool sumiria de baixo das consultas. Mora aqui porque só `lib/db` fala com o `pg` — quem
 * ouve (o fluxo das notificações) recebe a conexão pronta, com o mesmo endereço e o mesmo TLS do
 * resto do sistema.
 */
export function openListenClient(url: string, ca?: string): ListenClient {
  return new Client(connectionOptions(url, ca));
}
