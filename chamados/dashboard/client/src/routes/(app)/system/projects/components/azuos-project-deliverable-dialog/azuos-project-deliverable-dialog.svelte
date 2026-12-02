<!--
  @component
  CADASTRAR OU EDITAR UMA ENTREGA / MARCO DE PROJETO, num diálogo.

  Usado na página do sistema (`/system/projects/[id]`) e no atalho rápido "+ Entrega" dentro do
  Mapa de Projetos. Permite informar título, situação, prazo, responsável e descrição opcional, e
  excluir a entrega em modo de edição.
-->
<script lang="ts" module>
  import { type SoftwareProjectDeliverableFormModel } from '$lib/hooks/use-software-project-deliverable-form/use-software-project-deliverable-form.svelte';

  export type AzuosProjectDeliverableDialogProps = {
    open: boolean;
    projectName?: string | null;
    model: SoftwareProjectDeliverableFormModel;
    onClose: () => void;
  };
</script>

<script lang="ts">
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import {
    PROJECT_DELIVERABLE_STATUSES,
    PROJECT_DELIVERABLE_STATUS_LABELS,
  } from '@template/shared/domain/software-project.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import DateField from '$lib/components/azuos-date-field/azuos-date-field.svelte';
  import { Dialog, DialogTitle } from '$lib/components/azuos-dialog/azuos-dialog';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import PersonPickerField from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import SelectField from '$lib/components/azuos-select-field/azuos-select-field.svelte';
  import TextAreaField from '$lib/components/azuos-text-area-field/azuos-text-area-field.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';

  let {
    open = $bindable(false),
    projectName = null,
    model,
    onClose,
  }: AzuosProjectDeliverableDialogProps = $props();

  const isEdit = $derived(model.data.mode === 'edit');
  const isBusy = $derived(model.state.isSubmitting || model.state.isDeleting);

  const statusOptions = PROJECT_DELIVERABLE_STATUSES.map((status) => ({
    value: status,
    label: PROJECT_DELIVERABLE_STATUS_LABELS[status],
  }));
</script>

<Dialog
  {open}
  onOpenChange={(value) => {
    if (!value) onClose();
  }}
>
  <DialogContent>
    <div class="flex flex-col gap-1">
      <DialogTitle class="text-foreground text-lg font-semibold">
        {isEdit ? 'Editar entrega' : 'Nova entrega'}
      </DialogTitle>
      {#if projectName}
        <p class="text-muted-foreground text-xs">{projectName}</p>
      {/if}
    </div>

    {#if model.state.error}
      <ErrorState data={{ message: model.state.error }} ui={{ variant: 'inline' }} />
    {/if}

    <form
      onsubmit={(event) => {
        event.preventDefault();
        model.actions.onSubmit();
      }}
      class="flex flex-col gap-4"
    >
      <TextField
        data={{
          label: 'Título da entrega',
          name: 'title',
          value: model.data.fields.title.value,
          placeholder: 'Ex: Novo mapa de projetos em Clusters e Timeline',
          isRequired: true,
        }}
        state={{ error: model.data.fields.title.error, isDisabled: isBusy }}
        actions={{
          onChange: (val) => model.actions.onChange('title', val),
          onBlur: () => model.actions.onBlur('title'),
        }}
      />

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-1.5">
          <span class="text-ink-700 text-sm font-medium">Situação</span>
          <SelectField
            data={{
              value: model.data.fields.status.value,
              options: statusOptions,
            }}
            ui={{ ariaLabel: 'Situação da entrega' }}
            state={{ isDisabled: isBusy }}
            actions={{ onChange: (val) => model.actions.onChange('status', val) }}
          />
        </div>

        <DateField
          data={{
            label: 'Prazo',
            name: 'dueDate',
            value: model.data.fields.dueDate.value || null,
          }}
          state={{ error: model.data.fields.dueDate.error, isDisabled: isBusy }}
          actions={{
            onChange: (val) => model.actions.onChange('dueDate', val ?? ''),
            onBlur: () => model.actions.onBlur('dueDate'),
          }}
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <span class="text-ink-700 text-sm font-medium">Responsável</span>
        <PersonPickerField
          data={{
            value: model.data.fields.ownerId.value,
            people: model.data.people,
            leading: [{ value: '', label: '(Sem responsável)' }],
          }}
          ui={{
            ariaLabel: 'Responsável pela entrega',
            placeholder: '(Sem responsável)',
            className: 'w-full',
          }}
          state={{ isDisabled: isBusy }}
          actions={{ onChange: (val) => model.actions.onChange('ownerId', val) }}
        />
      </div>

      <TextAreaField
        data={{
          label: 'Descrição',
          name: 'description',
          value: model.data.fields.description.value,
          placeholder: 'Detalhes do escopo, critério de pronto ou dependências (opcional)',
          maxLength: 1000,
        }}
        ui={{ rows: 3 }}
        state={{ error: model.data.fields.description.error, isDisabled: isBusy }}
        actions={{
          onChange: (val) => model.actions.onChange('description', val),
          onBlur: () => model.actions.onBlur('description'),
        }}
      />

      <div class="border-border mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <div>
          {#if isEdit}
            <ActionButton
              data={{ label: 'Excluir', loadingLabel: 'Excluindo…' }}
              ui={{ variant: 'ghost', icon: Trash2, className: 'text-destructive' }}
              state={{ isLoading: model.state.isDeleting, isDisabled: isBusy }}
              actions={{ onClick: model.actions.onDelete }}
            />
          {/if}
        </div>

        <div class="flex items-center gap-2">
          <ActionButton
            data={{ label: 'Cancelar' }}
            ui={{ variant: 'secondary' }}
            state={{ isDisabled: isBusy }}
            actions={{ onClick: onClose }}
          />
          <ActionButton
            data={{ label: 'Salvar', loadingLabel: 'Salvando…' }}
            ui={{ variant: 'primary' }}
            state={{ isLoading: model.state.isSubmitting, isDisabled: isBusy }}
            actions={{ onClick: model.actions.onSubmit }}
          />
        </div>
      </div>
    </form>
  </DialogContent>
</Dialog>
