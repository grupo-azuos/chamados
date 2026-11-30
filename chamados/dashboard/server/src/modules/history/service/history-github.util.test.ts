import { describe, expect, it } from 'vitest';
import { githubHistorySummary } from './history-github.util';

describe('githubHistorySummary', () => {
  // feliz
  it('keeps the readable pull request summary without the webhook payload', () => {
    expect(githubHistorySummary({
      action: 'synchronize', number: 30,
      repository: { full_name: 'example/app', private: true, token: 'hidden' },
      pull_request: {
        title: 'Corrige o cadastro', html_url: 'https://github.com/example/app/pull/30', state: 'open',
        head: { ref: 'bugfix/form', repo: { huge: 'x'.repeat(5000) } }, base: { ref: 'develop' },
      },
    })).toEqual({
      githubAction: 'Atualizou os commits', repositoryName: 'example/app', githubNumber: 30,
      title: 'Corrige o cadastro', githubUrl: 'https://github.com/example/app/pull/30', status: 'Aberto',
      sourceBranch: 'bugfix/form', targetBranch: 'develop',
    });
  });

  // triste
  it('ignores unexpected objects and never prints an unknown action', () => {
    expect(githubHistorySummary({ action: { token: 'hidden' }, repository: [], pull_request: null }))
      .toEqual({ githubAction: 'Evento recebido do GitHub' });
  });

  // feliz
  it('summarizes pushes and merged pull requests', () => {
    expect(githubHistorySummary({ ref: 'refs/heads/develop', commits: [{}, {}] }))
      .toMatchObject({ sourceBranch: 'refs/heads/develop', commitCount: 2 });
    expect(githubHistorySummary({ action: 'closed', pull_request: { merged: true, state: 'closed' } }))
      .toMatchObject({ status: 'Integrado' });
  });
});
