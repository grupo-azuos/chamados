import {
  isTaskDueSoon,
  isTaskOverdue,
  TASK_ORIGIN_LABELS,
  TASK_STATUS_LABELS,
  type TaskOrigin,
  type TaskStatus,
} from '@template/shared/domain/task-flow.util';
import { type Task, type TaskListQuery } from '@template/shared/schemas/task.schema';

import {
  type DataViewConfig,
  type DataViewState,
} from '$lib/hooks/use-data-view/use-data-view.svelte';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DE TAREFAS — o que a busca olha, os quatro cards, os outros
 * indicadores, o RESPONSÁVEL em destaque e os filtros do painel. Tudo sai do que a tarefa JÁ TEM
 * (situação, prazo, responsável, origem, etapas, vínculos).
 *
 * O responsável, a situação, a origem, "Minhas" e "Arquivadas" vão também ao SERVIDOR
 * (`taskServerScopeOf`), como já iam: são eles que decidem quais tarefas vêm (até
 * `MAX_PAGE_SIZE`), e o calendário e a timeline só pedem o período à vista. "Minhas" depende de
 * quem pergunta — quem sabe é o servidor, e aqui ele não recorta de novo.
 *
 * Regra pura: o teste confere cada recorte com um relógio fixo.
 */

/** Uma situação fixa (`open`) ou uma própria (`stage:4`). */
export function matchesSituation(task: Task, value: string): boolean {
  if (value.startsWith('stage:')) return task.stage?.id === Number(value.slice('stage:'.length));

  return task.status === value;
}

/** Os campos da busca: título, descrição, responsável, situação, origem e as etapas. */
export function taskSearchFields(task: Task): string[] {
  return [
    task.title,
    task.description ?? '',
    task.owner?.name ?? '',
    task.stage?.label ?? TASK_STATUS_LABELS[task.status],
    TASK_ORIGIN_LABELS[task.origin],
    ...task.people.map((person) => person.name ?? ''),
    ...task.steps.map((step) => step.label),
  ];
}

/** `now` em milissegundos: o relógio parado da tela (ou o fixo do teste). */
export function taskDataViewConfig(nowMs: number): DataViewConfig<Task> {
  const now = new Date(nowMs);

  return {
    searchFieldsOf: taskSearchFields,
    cards: [
      { key: 'open', matches: (task) => task.status !== 'done' },
      { key: 'overdue', matches: (task) => isTaskOverdue(task, now) },
      { key: 'due-soon', matches: (task) => isTaskDueSoon(task, 7, now) },
      { key: 'done', matches: (task) => task.status === 'done' },
    ],
    indicators: [
      { key: 'unowned', matches: (task) => task.owner === null },
      { key: 'pending-steps', matches: (task) => task.progress.done < task.progress.total },
      { key: 'linked', matches: (task) => task.links.length > 0 },
    ],
    featuredFilter: {
      key: 'ownerId',
      defaultValue: '',
      matches: (task, value) => task.owner?.id === value,
    },
    panelFilters: [
      { key: 'status', defaultValue: '', matches: matchesSituation },
      { key: 'origin', defaultValue: '', matches: (task, value) => task.origin === value },
      /* De quem é: o servidor já trouxe só as minhas; aqui não há como saber quem pergunta. */
      { key: 'mine', defaultValue: '', matches: () => true },
      /* Em uso ou arquivadas: o servidor já trouxe as do lado escolhido. */
      {
        key: 'archived',
        defaultValue: '',
        matches: (task, value) => (value === 'only') === (task.archive !== null),
      },
    ],
  };
}

/** O recorte que vai ao servidor, no formato da API (vazio não vai). */
export type TaskServerScope = Pick<
  Partial<TaskListQuery>,
  'search' | 'status' | 'stageId' | 'origin' | 'ownerId' | 'mine' | 'archived'
>;

/** A situação do filtro vira o parâmetro certo: a fixa vai em `status`, a própria em `stageId`. */
export function situationParams(value: string): { status?: TaskStatus; stageId?: number } {
  if (!value) return {};
  if (value.startsWith('stage:')) return { stageId: Number(value.slice('stage:'.length)) };

  return { status: value as TaskStatus };
}

export function taskServerScopeOf(view: DataViewState, search: string): TaskServerScope {
  return {
    search: search || undefined,
    ...situationParams(view.panel.status ?? ''),
    origin: (view.panel.origin || undefined) as TaskOrigin | undefined,
    ownerId: view.featured || undefined,
    mine: view.panel.mine === 'mine' || undefined,
    archived: view.panel.archived === 'only' ? 'only' : 'hide',
  };
}
