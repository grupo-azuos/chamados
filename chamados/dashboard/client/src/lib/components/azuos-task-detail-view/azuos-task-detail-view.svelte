<!--
  @component
  UMA TAREFA (a página, no formato do Paralegal) — o que fazer, quem faz e até quando; o FLUXO,
  com o que já foi concluído e quem concluiu (e "Personalizar" para montar as etapas); os
  VÍNCULOS, cada um levando à tela dele; e a LINHA DO TEMPO, com o nome de quem mexeu em cada coisa.

  As ações seguem a régua: a tarefa de chamado mostra "Abrir o chamado" no lugar de finalizar (ela
  acompanha o chamado); a de manutenção e a manual finalizam e reabrem; só a manual se exclui.
  Marcar a última etapa finaliza a tarefa sozinho.

  - `data`: `task`, `timeline`, `stepsDraft`, `now`, `backDestination`.
  - `state`: `isLoading`, `isHistoryLoading`, `isBusy`, `error`, `actionError`.
  - `actions`: `onFinish`, `onReopen`, `onToggleStep`, `onEditSteps`, `onStepsChange`,
    `onSaveSteps`, `onCancelSteps`, `onEdit`, `onRemoveLink`, `onRemove`, `onBack`.
-->
<script lang="ts" module>
  import { type Task } from '@template/shared/schemas/task.schema';
  import { type TaskGit } from '@template/shared/schemas/task-git.schema';

  import { type StepDraft } from '$lib/hooks/use-task-detail/use-task-detail.svelte';
  import { type TaskTimelineEntry } from '$lib/utils/task-history.util';

  export type AzuosTaskDetailViewProps = {
    data: {
      task: Task | null;
      timeline: TaskTimelineEntry[];
      stepsDraft: StepDraft[] | null;
      now?: Date;
      /** O destino do "voltar" ("o mapa", quando veio de lá). @default 'as tarefas' */
      backDestination?: string;
      /** O começo do endereço da área (`/infra`, `/system`). @default '/infra' */
      base?: string;
      /** O git do sistema (só na tarefa de Sistema com chamado): as branches dela e o grafo. */
      git?: TaskGit | null;
      /** O texto da anotação em escrita. */
      noteDraft?: string;
    };
    state: {
      isLoading: boolean;
      isHistoryLoading: boolean;
      isBusy: boolean;
      error: string | null;
      actionError: string | null;
      isNoting?: boolean;
      noteError?: string | null;
    };
    actions: {
      onFinish: () => void;
      onReopen: () => void;
      /** Define ou limpa o prazo (só data) direto na ficha da tarefa. */
      onSetDueDate?: (dueDate: string | null) => void;
      onToggleStep: (stepId: number, done: boolean) => void;
      onEditSteps: () => void;
      onStepsChange: (steps: StepDraft[]) => void;
      onSaveSteps: () => void;
      onCancelSteps: () => void;
      onEdit: () => void;
      onRemoveLink: (linkId: number) => void;
      /** A anotação na linha do tempo. Sem estas duas, o campo não aparece. */
      onNoteChange?: (text: string) => void;
      onAddNote?: () => void;
      onRemove: () => void;
      /** Devolve a tarefa arquivada a "Em uso". */
      onRestore: () => void;
      /** Abre o diálogo "Vincular". */
      onLink: () => void;
      /** O "voltar" pelo caminho da pessoa. Sem ele, o voltar é um link para as Tarefas. */
      onBack?: () => void;
    };
  };
</script>

<script lang="ts">
  import { TASK_NOTE_MAX_LENGTH } from '@template/shared/schemas/task.schema';
  import TaskNoteForm from '$lib/components/azuos-task-note-form/azuos-task-note-form.svelte';
  import Archive from '@lucide/svelte/icons/archive';
  import ArchiveRestore from '@lucide/svelte/icons/archive-restore';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import CheckCircle2 from '@lucide/svelte/icons/check-circle-2';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Link2 from '@lucide/svelte/icons/link-2';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import {
    TASK_LINK_KIND_LABELS,
    TASK_ORIGIN_LABELS,
    TASK_STATUS_TONES,
  } from '@template/shared/domain/task-flow.util';

  import ActionButton, { actionButton } from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import BackButton from '$lib/components/azuos-back-button/azuos-back-button.svelte';
  import CheckboxField from '$lib/components/azuos-checkbox-field/azuos-checkbox-field.svelte';
  import DeadlinePicker from '$lib/components/azuos-deadline-picker/azuos-deadline-picker.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import LoadingState from '$lib/components/azuos-loading-state/azuos-loading-state.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import PageHeader from '$lib/components/azuos-page-header/azuos-page-header.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import ProgressBar from '$lib/components/azuos-progress-bar/azuos-progress-bar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import { moved } from '$lib/hooks/use-task-detail/use-task-detail.svelte';
  import { formatDay, taskDueBadge, taskPercentage } from '$lib/utils/task-due.util';
  import { situationOf } from '$lib/utils/task-stage.util';
  import { linkHref } from '$lib/utils/task-map.util';
  import TaskGitView from '$lib/components/azuos-task-git/azuos-task-git.svelte';
  import TaskHistory from '$lib/components/azuos-task-history/azuos-task-history.svelte';

  let { data, state: viewState, actions }: AzuosTaskDetailViewProps = $props();

  const DUE_TONE = { danger: 'danger', warning: 'warning', neutral: 'neutral' } as const;

  function changeStep(steps: StepDraft[], index: number, label: string): StepDraft[] {
    return steps.map((step, at) => (at === index ? { ...step, label } : step));
  }
</script>

{#snippet fact(label: string, value: string)}
  <div class="flex flex-col gap-1">
    <dt class="text-muted-foreground">{label}</dt>
    <dd class="text-foreground">{value}</dd>
  </div>
{/snippet}

<section class="flex flex-col gap-6 p-6">
  <BackButton
    data={{ destination: data.backDestination ?? 'as tarefas', to: actions.onBack ? undefined : `${data.base ?? '/infra'}/tasks` }}
    actions={actions.onBack ? { onClick: actions.onBack } : undefined}
  />

  {#if viewState.isLoading}
    <LoadingState data={{ label: 'Carregando a tarefa…' }} />
  {:else if viewState.error || !data.task}
    <ErrorState data={{ title: 'A tarefa não carregou', message: viewState.error ?? 'Tarefa não encontrada.' }} />
  {:else}
    {@const task = data.task}
    {@const due = taskDueBadge(task, data.now)}
    {@const isDone = task.status === 'done'}
    <!-- O molde de toda ficha: o cabeçalho da tela (título e as ações) e, embaixo, os dados da
         tarefa no card de conteúdo do grupo — e não um cabeçalho desenhado como card. -->
    <PageHeader data={{ title: task.title, description: TASK_ORIGIN_LABELS[task.origin] }}>
      <div class="flex flex-wrap gap-2">
        {#if task.origin === 'ticket' && task.ticketId}
          <!-- A tarefa do chamado acompanha o chamado: quem finaliza é ele. É um link (tem
               endereço), com o desenho do botão principal. -->
          <a href={`${data.base ?? '/infra'}/tickets/${task.ticketId}`} class={actionButton({ variant: 'primary' })}>
            <ExternalLink aria-hidden="true" /> Abrir o chamado
          </a>
        {:else}
          <ActionButton
            data={{ label: isDone ? 'Reabrir' : 'Finalizar' }}
            ui={{ icon: isDone ? RotateCcw : CheckCircle2, variant: isDone ? 'secondary' : 'primary' }}
            state={{ isDisabled: viewState.isBusy || task.archive !== null }}
            actions={{ onClick: isDone ? actions.onReopen : actions.onFinish }}
          />
        {/if}
        <ActionButton
          data={{ label: 'Editar' }}
          ui={{ icon: Pencil, variant: 'secondary' }}
          state={{ isDisabled: viewState.isBusy }}
          actions={{ onClick: actions.onEdit }}
        />
        <!-- Excluir ARQUIVA (como no Paralegal): a tarefa sai de "Em uso" e volta pelo Desarquivar. -->
        <ActionButton
          data={{ label: task.archive ? 'Desarquivar' : 'Arquivar' }}
          ui={{ icon: task.archive ? ArchiveRestore : Archive, variant: 'ghost' }}
          state={{ isDisabled: viewState.isBusy }}
          actions={{ onClick: task.archive ? actions.onRestore : actions.onRemove }}
        />
      </div>
    </PageHeader>

    <ContentCard data={{ label: 'Dados da tarefa', title: 'Dados da tarefa' }}>
      {#snippet body()}
        <div class="flex flex-col gap-4 pb-1">
          <div class="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge
              data={{ label: situationOf(task).label }}
              ui={{ tone: TASK_STATUS_TONES[task.status], color: situationOf(task).color, icon: situationOf(task).icon }}
            />
            {#if due}<StatusBadge data={{ label: due.label }} ui={{ tone: DUE_TONE[due.tone] }} />{/if}
            {#if task.archive}<StatusBadge data={{ label: 'Arquivada' }} ui={{ tone: 'neutral' }} />{/if}
          </div>
          <dl class="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div class="flex flex-col gap-1">
              <dt class="text-muted-foreground">Responsável</dt>
              <dd class="text-foreground flex items-center gap-2">
                {#if task.owner}
                  <PersonAvatar
                    name={task.owner.name ?? 'Sem cadastro'}
                    avatarUrl={task.owner.avatarUrl}
                    personId={task.owner.id}
                    ui={{ size: 'sm' }}
                  />
                  {task.owner.name ?? 'Sem cadastro'}
                {:else}
                  Sem responsável
                {/if}
              </dd>
            </div>
            {@render fact('Início', formatDay(task.startDate))}
            <div class="flex flex-col gap-1">
              <dt class="text-muted-foreground">Prazo</dt>
              <dd class="text-foreground">
                {#if actions.onSetDueDate && !task.archive}
                  <DeadlinePicker
                    data={{
                      value: task.dueDate,
                      min: task.startDate,
                      label: due?.label ?? null,
                      emptyLabel: 'Definir prazo',
                      ariaLabel: 'Definir prazo da tarefa',
                    }}
                    ui={{ tone: due ? DUE_TONE[due.tone] : 'neutral', size: 'md' }}
                    state={{ isSaving: viewState.isBusy }}
                    actions={{ onChange: (value) => actions.onSetDueDate?.(value) }}
                  />
                {:else}
                  {due?.label ?? 'Sem prazo'}
                {/if}
              </dd>
            </div>
            {@render fact('Criada por', task.createdBy?.name ?? 'Sistema')}
          </dl>
          {#if task.people.length > 0}
            <div class="flex flex-col gap-1 text-sm">
              <span class="text-muted-foreground">Participantes</span>
              <ul aria-label="Participantes" class="flex flex-wrap gap-x-4 gap-y-2">
                {#each task.people as person (person.id)}
                  <li class="text-foreground flex items-center gap-2">
                    <PersonAvatar
                      name={person.name ?? 'Sem cadastro'}
                      avatarUrl={person.avatarUrl}
                      personId={person.id}
                      ui={{ size: 'sm' }}
                    />
                    {person.name ?? 'Sem cadastro'}
                  </li>
                {/each}
              </ul>
            </div>
          {/if}
          {#if task.description}
            <p class="text-foreground text-sm whitespace-pre-line">{task.description}</p>
          {/if}
        </div>
      {/snippet}
    </ContentCard>

    {#if viewState.actionError}
      <ErrorState data={{ message: viewState.actionError }} ui={{ variant: 'inline' }} />
    {/if}

    <div class="grid gap-6 xl:grid-cols-2">
      <div class="flex min-w-0 flex-col gap-6">
        <ContentCard data={{ label: 'Fluxo', title: 'Fluxo', meta: 'Marcar a última etapa finaliza a tarefa.' }}>
{#snippet tools()}
            {#if !data.stepsDraft}
              <ActionButton
                data={{ label: 'Personalizar' }}
                ui={{ icon: Pencil, variant: 'ghost', size: 'sm' }}
                state={{ isDisabled: viewState.isBusy }}
                actions={{ onClick: actions.onEditSteps }}
              />
            {/if}
          {/snippet}
{#snippet body()}
<div class="pb-1">
          
          <div class="flex flex-col gap-4">
            <ProgressBar
              data={{ percentage: taskPercentage(task), done: task.progress.done, total: task.progress.total }}
              ui={{ showCount: true, itemLabel: 'etapas', emptyLabel: 'Sem etapas' }}
            />
            {#if data.stepsDraft}
              {@const steps = data.stepsDraft}
              <div class="flex flex-col gap-3">
                <ol class="flex flex-col gap-2" aria-label="Etapas do fluxo">
                  {#each steps as step, index (step.id ?? `new-${index}`)}
                    <li class="flex items-end gap-2">
                      <TextField
                        data={{ label: `Etapa ${index + 1}`, name: `step-label-${index}`, value: step.label }}
                        ui={{ className: 'flex-1' }}
                        state={{ isDisabled: viewState.isBusy }}
                        actions={{ onChange: (label: string) => actions.onStepsChange(changeStep(steps, index, label)) }}
                      />
                      <ActionButton
                        data={{ label: 'Subir etapa' }}
                        ui={{ icon: ArrowUp, variant: 'ghost', isIconOnly: true, size: 'lg' }}
                        state={{ isDisabled: viewState.isBusy || index === 0 }}
                        actions={{ onClick: () => actions.onStepsChange(moved(steps, index, -1)) }}
                      />
                      <ActionButton
                        data={{ label: 'Descer etapa' }}
                        ui={{ icon: ArrowDown, variant: 'ghost', isIconOnly: true, size: 'lg' }}
                        state={{ isDisabled: viewState.isBusy || index === steps.length - 1 }}
                        actions={{ onClick: () => actions.onStepsChange(moved(steps, index, 1)) }}
                      />
                      <ActionButton
                        data={{ label: 'Tirar etapa' }}
                        ui={{ icon: Trash2, variant: 'ghost', isIconOnly: true, size: 'lg' }}
                        state={{ isDisabled: viewState.isBusy }}
                        actions={{ onClick: () => actions.onStepsChange(steps.filter((_, at) => at !== index)) }}
                      />
                    </li>
                  {/each}
                </ol>
                <div>
                  <ActionButton
                    data={{ label: 'Pôr etapa' }}
                    ui={{ icon: Plus, variant: 'secondary', size: 'sm' }}
                    state={{ isDisabled: viewState.isBusy }}
                    actions={{ onClick: () => actions.onStepsChange([...steps, { label: '' }]) }}
                  />
                </div>
                <div class="flex justify-end gap-2">
                  <ActionButton
                    data={{ label: 'Cancelar' }}
                    ui={{ variant: 'ghost' }}
                    state={{ isDisabled: viewState.isBusy }}
                    actions={{ onClick: actions.onCancelSteps }}
                  />
                  <ActionButton
                    data={{ label: 'Salvar fluxo', loadingLabel: 'Salvando…' }}
                    state={{ isLoading: viewState.isBusy }}
                    actions={{ onClick: actions.onSaveSteps }}
                  />
                </div>
              </div>
            {:else if task.steps.length === 0}
              <p class="text-muted-foreground text-sm">Sem etapas. Use "Personalizar" para montar o fluxo.</p>
            {:else}
              <ol class="flex flex-col gap-2" aria-label="Etapas">
                {#each task.steps as step (step.id)}
                  <li class="flex flex-wrap items-center gap-2">
                    <CheckboxField
                      data={{ label: step.label, name: `step-${step.id}`, isChecked: step.done }}
                      state={{ isDisabled: viewState.isBusy }}
                      actions={{ onChange: (done: boolean) => actions.onToggleStep(step.id, done) }}
                    />
                    {#if step.done && step.doneBy}
                      <span class="text-muted-foreground text-xs">feita por {step.doneBy.name ?? 'Sem cadastro'}</span>
                    {/if}
                  </li>
                {/each}
              </ol>
            {/if}
          </div>
        </div>
{/snippet}
</ContentCard>

        <ContentCard data={{ label: 'Vínculos', title: 'Vínculos', meta: 'Clique para abrir. "Vincular" busca no cadastro.' }}>
{#snippet tools()}
            <ActionButton
              data={{ label: 'Vincular' }}
              ui={{ icon: Link2, variant: 'ghost', size: 'sm' }}
              state={{ isDisabled: viewState.isBusy }}
              actions={{ onClick: actions.onLink }}
            />
          {/snippet}
{#snippet body()}
<div class="pb-1">
          
          {#if task.links.length === 0}
            <EmptyState
              data={{ title: 'Sem vínculos', description: 'Vincule os chamados, computadores, peças e itens que esta tarefa toca.' }}
              ui={{ icon: ListChecks }}
            />
          {:else}
            <ul class="flex flex-col gap-1" aria-label="Vínculos">
              {#each task.links as link (link.id)}
                {@const label = link.label ?? TASK_LINK_KIND_LABELS[link.kind]}
                <li class="rounded-control hover:bg-hover-veil flex flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1">
                  <span class="text-muted-foreground text-xs">{TASK_LINK_KIND_LABELS[link.kind]}</span>
                  {#if link.label !== null}
                    <a href={linkHref(link, data.base)} class="text-primary min-w-0 flex-1 truncate text-sm hover:underline">{label}</a>
                  {:else}
                    <span class="text-muted-foreground min-w-0 flex-1 truncate text-sm">{label} — saiu do cadastro</span>
                  {/if}
                  {#if link.source === 'ticket'}
                    <!-- Veio do chamado (o estoque que ele usou, a máquina): muda-se no chamado. -->
                    <span class="text-muted-foreground text-xs">do chamado</span>
                  {:else}
                    <ActionButton
                      data={{ label: `Desvincular ${label}` }}
                      ui={{ icon: Trash2, variant: 'ghost', isIconOnly: true, size: 'sm' }}
                      state={{ isDisabled: viewState.isBusy }}
                      actions={{ onClick: () => actions.onRemoveLink(link.id) }}
                    />
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </div>
{/snippet}
</ContentCard>
      </div>

      <!-- Cada coluna empilha os próprios cards: numa grade de linhas, a Linha do tempo esperava
           o fim das Branches e deixava um vão embaixo dos Vínculos. -->
      <div class="flex min-w-0 flex-col gap-6">
      {#if data.git}
        {@const git = data.git}
        <ContentCard data={{ label: 'Branches', title: 'Branches', meta: 'As do sistema com a tarefa, o chamado ou a issue no nome.' }}>
{#snippet body()}
<div class="pb-1">
          <TaskGitView data={{ git, now: data.now }} />
        </div>
{/snippet}
</ContentCard>
      {/if}

      <ContentCard data={{ label: 'Linha do tempo', title: 'Linha do tempo', meta: 'Cada mudança, com quem fez — e as anotações.' }}>
{#snippet body()}
<div class="pb-1">
        {#if actions.onNoteChange && actions.onAddNote}
          <div class="mb-4">
            <TaskNoteForm
              data={{ value: data.noteDraft ?? '', maxLength: TASK_NOTE_MAX_LENGTH }}
              state={{ isSaving: viewState.isNoting ?? false, error: viewState.noteError ?? null }}
              actions={{ onChange: actions.onNoteChange, onSubmit: actions.onAddNote }}
            />
          </div>
        {/if}
        <TaskHistory data={{ entries: data.timeline }} state={{ isLoading: viewState.isHistoryLoading }} />
      </div>
{/snippet}
</ContentCard>
      </div>
    </div>
  {/if}
</section>
