/**
 * Prepara o git desta máquina para o fluxo do projeto. Roda sozinho no `npm install`.
 *
 * 1. O Git-Flow do Tower lê as chaves `gitflow.*` do `.git/config`. Gravá-las aqui faz o
 *    Tower já abrir com o Git-Flow inicializado, com os mesmos nomes de branch que o Claude
 *    e a trava de branch (`branch-guard.sh`) usam — sem ninguém precisar clicar em
 *    "Initialize" e escolher prefixo à mão, que é onde uma máquina acaba com `master` e outra
 *    com `main`.
 * 2. O template de mensagem de commit (`.gitmessage`) aparece no editor.
 * 3. Instala o hook `reference-transaction`, que o husky não conhece. Ele recusa título de
 *    commit ou merge fora do padrão mesmo com `--no-verify`.
 *
 * Só grava o que ainda não existe: quem já configurou diferente na própria máquina não é
 * sobrescrito. Sem git (projeto baixado em .zip), não faz nada.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, chmodSync, existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const SETTINGS = {
  'gitflow.branch.master': 'main',
  'gitflow.branch.develop': 'develop',
  'gitflow.prefix.feature': 'feature/',
  'gitflow.prefix.bugfix': 'bugfix/',
  'gitflow.prefix.release': 'release/',
  'gitflow.prefix.hotfix': 'hotfix/',
  'gitflow.prefix.support': 'support/',
  'gitflow.prefix.versiontag': 'prod/v',
  'commit.template': '.gitmessage',
};

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function isInsideRepository() {
  try {
    return git(['rev-parse', '--is-inside-work-tree']) === 'true';
  } catch {
    return false;
  }
}

function readLocal(key) {
  try {
    return git(['config', '--local', '--get', key]);
  } catch {
    return '';
  }
}

/** Copia a trava para a pasta que o husky gera, assim ela vale também em branch antiga. */
function installTitleLock() {
  const hooks = resolve(git(['rev-parse', '--show-toplevel']), readLocal('core.hooksPath'));
  const source = dirname(hooks);
  if (basename(hooks) !== '_' || !existsSync(join(source, 'reference-transaction'))) return;
  for (const name of ['commit-title.sh', 'reference-transaction']) {
    copyFileSync(join(source, name), join(hooks, name));
    chmodSync(join(hooks, name), 0o755);
  }
}

if (isInsideRepository()) {
  for (const [key, value] of Object.entries(SETTINGS)) {
    if (readLocal(key) !== '') continue;
    git(['config', '--local', key, value]);
  }
  installTitleLock();
}
