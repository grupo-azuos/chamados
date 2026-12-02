/** O webhook guarda objetos técnicos enormes; o histórico recebe só o resumo que a equipe lê. */
export function githubHistorySummary(body: Record<string, unknown>): Record<string, unknown> {
  const repository = recordOf(body.repository);
  const pullRequest = recordOf(body.pull_request);
  const issue = recordOf(body.issue);
  const item = pullRequest ?? issue;

  return Object.fromEntries(Object.entries({
    githubAction: actionLabel(body.action),
    repositoryName: textOf(repository?.full_name),
    githubNumber: numberOf(body.number ?? item?.number),
    title: textOf(item?.title),
    githubUrl: textOf(item?.html_url),
    status: stateOf(item),
    ...branchSummary(pullRequest, body.ref),
    commitCount: Array.isArray(body.commits) ? body.commits.length : undefined,
  }).filter(([, value]) => value !== undefined));
}

function branchSummary(pullRequest: Record<string, unknown> | null, ref: unknown) {
  return {
    sourceBranch: textOf(recordOf(pullRequest?.head)?.ref ?? ref),
    targetBranch: textOf(recordOf(pullRequest?.base)?.ref),
  };
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function textOf(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.slice(0, 500) : undefined;
}

function numberOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function stateOf(item: Record<string, unknown> | null): string | undefined {
  if (item?.merged === true) return 'Integrado';
  if (item?.state === 'open') return 'Aberto';
  if (item?.state === 'closed') return 'Fechado';
  return undefined;
}

function actionLabel(value: unknown): string {
  const labels: Record<string, string> = {
    opened: 'Abriu', closed: 'Fechou', reopened: 'Reabriu', synchronize: 'Atualizou os commits',
    edited: 'Editou', created: 'Criou', deleted: 'Excluiu', labeled: 'Adicionou etiqueta',
    unlabeled: 'Removeu etiqueta', assigned: 'Atribuiu responsável', unassigned: 'Removeu responsável',
  };
  return typeof value === 'string' ? labels[value] ?? 'Evento recebido do GitHub' : 'Evento recebido do GitHub';
}
