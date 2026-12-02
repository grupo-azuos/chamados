<!--
  @component
  CADASTRAR OU EDITAR UM SISTEMA (projeto de software), num diálogo.

  Os campos ficam divididos em duas seções (`<fieldset>` + `<legend>`):
  - **Identificação**: nome, repositório no GitHub, situação, cor identificadora e descrição.
  - **Planejamento e acompanhamento**: responsável (campo de pessoa com foto), previsão de entrega
    e foco atual ("o que está em andamento agora" no mapa do gestor).

  - `open`: o diálogo aberto (bindable).
  - `model`: o view-model do formulário.
  - `onClose`: cancelar ou fechar.
-->
<script lang="ts">
  import {
    SOFTWARE_PROJECT_COLORS,
    SOFTWARE_PROJECT_COLOR_LABELS,
  } from '@template/shared/domain/software-project.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ComboboxField from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
  import DateField from '$lib/components/azuos-date-field/azuos-date-field.svelte';
  import { Dialog, DialogTitle } from '$lib/components/azuos-dialog/azuos-dialog';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import PersonPickerField from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import SelectField from '$lib/components/azuos-select-field/azuos-select-field.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import { type SoftwareProjectFormModel } from '$lib/hooks/use-software-project-form/use-software-project-form.svelte';

  let {
    open = $bindable(false),
    model,
    onClose,
  }: {
    open: boolean;
    model: SoftwareProjectFormModel;
    onClose: () => void;
  } = $props();

  const isEdit = $derived(model.data.mode === 'edit');

  const colorOptions = SOFTWARE_PROJECT_COLORS.map((col) => ({
    value: col,
    label: SOFTWARE_PROJECT_COLOR_LABELS[col],
  }));
</script>

<Dialog
  {open}
  onOpenChange={(value) => {
    if (!value) onClose();
  }}
>
  <DialogContent>
    <div class="flex items-center justify-between">
      <DialogTitle class="text-foreground text-lg font-semibold">
        {isEdit ? 'Editar sistema' : 'Novo sistema'}
      </DialogTitle>
    </div>

    {#if model.state.error}
      <ErrorState data={{ message: model.state.error }} ui={{ variant: 'inline' }} />
    {/if}

    <form
      onsubmit={(e) => {
        e.preventDefault();
        model.actions.onSubmit();
      }}
      class="flex flex-col gap-5"
    >
      <fieldset class="flex flex-col gap-4 border-0 p-0">
        <legend class="text-foreground mb-2 text-sm font-semibold">Identificação</legend>

        <TextField
          data={{
            label: 'Nome do sistema',
            name: 'name',
            value: model.data.fields.name.value,
            placeholder: 'Ex: Azuos Ticket, Portal do Cliente, ERP',
            isRequired: true,
          }}
          state={{
            error: model.data.fields.name.error,
            isDisabled: model.state.isSubmitting,
          }}
          actions={{
            onChange: (val: string) => model.actions.onChange('name', val),
            onBlur: () => model.actions.onBlur('name'),
          }}
        />

        <TextField
          data={{
            label: 'Repositório no GitHub',
            name: 'repositoryUrl',
            value: model.data.fields.repositoryUrl.value,
            placeholder: 'Ex: grupo-azuos/chamados ou https://github.com/...',
            isRequired: true,
          }}
          state={{
            error: model.data.fields.repositoryUrl.error,
            isDisabled: model.state.isSubmitting,
          }}
          actions={{
            onChange: (val: string) => model.actions.onChange('repositoryUrl', val),
            onBlur: () => model.actions.onBlur('repositoryUrl'),
          }}
        />

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1.5">
            <span class="text-ink-700 text-sm font-medium">Situação</span>
            <ComboboxField
              data={{
                value: model.data.fields.status.value,
                options: model.data.statusOptions,
              }}
              ui={{
                ariaLabel: 'Situação',
                placeholder: 'Escolha ou cadastre uma situação',
                searchPlaceholder: 'Buscar situação…',
                createLabel: 'Cadastrar',
                className: 'w-full',
              }}
              state={{
                isDisabled: model.state.isSubmitting || model.state.isLoadingStatuses,
                isInvalid: Boolean(model.data.fields.status.error || model.state.statusError),
              }}
              actions={{
                onChange: (val) => model.actions.onChange('status', val),
                onCreate: model.actions.onCreateStatus,
              }}
            />
            {#if model.state.isCreatingStatus}
              <p class="text-muted-foreground text-xs" role="status">Cadastrando situação…</p>
            {/if}
            {#if model.data.fields.status.error || model.state.statusError}
              <p class="text-destructive text-xs" role="alert">
                {model.data.fields.status.error ?? model.state.statusError}
              </p>
            {/if}
          </div>

          <div class="flex flex-col gap-1.5">
            <span class="text-ink-700 text-sm font-medium">Cor identificadora</span>
            <SelectField
              data={{
                value: model.data.fields.color.value,
                options: colorOptions,
              }}
              ui={{ ariaLabel: 'Cor identificadora' }}
              actions={{
                onChange: (val) => model.actions.onChange('color', val),
              }}
            />
          </div>
        </div>

        <TextField
          data={{
            label: 'Descrição',
            name: 'description',
            value: model.data.fields.description.value,
            placeholder: 'O que este sistema faz e quais áreas o utilizam',
          }}
          state={{
            error: model.data.fields.description.error,
            isDisabled: model.state.isSubmitting,
          }}
          actions={{
            onChange: (val: string) => model.actions.onChange('description', val),
            onBlur: () => model.actions.onBlur('description'),
          }}
        />
      </fieldset>

      <fieldset class="border-border flex flex-col gap-4 border-t border-x-0 border-b-0 pt-4 p-0">
        <legend class="text-foreground mb-2 text-sm font-semibold">
          Planejamento e acompanhamento
        </legend>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <!-- Só informação: diz quem responde pelo sistema, sem mudar a quem os chamados vão. -->
          <div class="flex flex-col gap-1.5">
            <span class="text-ink-700 text-sm font-medium">Responsável</span>
            <PersonPickerField
              data={{
                value: model.data.fields.responsibleId.value,
                people: model.data.responsiblePeople,
                leading: [{ value: '', label: '(Sem responsável)' }],
              }}
              ui={{
                ariaLabel: 'Responsável pelo sistema',
                placeholder: '(Sem responsável)',
                className: 'w-full',
              }}
              state={{ isDisabled: model.state.isSubmitting }}
              actions={{
                onChange: (val) => model.actions.onChange('responsibleId', val),
              }}
            />
          </div>

          <DateField
            data={{
              label: 'Previsão de entrega',
              name: 'targetDate',
              value: model.data.fields.targetDate.value || null,
            }}
            state={{
              error: model.data.fields.targetDate.error,
              isDisabled: model.state.isSubmitting,
            }}
            actions={{
              onChange: (val) => model.actions.onChange('targetDate', val ?? ''),
              onBlur: () => model.actions.onBlur('targetDate'),
            }}
          />
        </div>

        <TextField
          data={{
            label: 'Foco atual',
            name: 'currentFocus',
            value: model.data.fields.currentFocus.value,
            placeholder: 'Ex: Entregando novo mapa em Clusters e Timeline para o gestor',
          }}
          state={{
            error: model.data.fields.currentFocus.error,
            isDisabled: model.state.isSubmitting,
          }}
          actions={{
            onChange: (val: string) => model.actions.onChange('currentFocus', val),
            onBlur: () => model.actions.onBlur('currentFocus'),
          }}
        />
      </fieldset>

      <div
        class="border-border mt-2 flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-end"
      >
        <ActionButton
          data={{ label: 'Cancelar' }}
          ui={{ variant: 'secondary' }}
          actions={{ onClick: onClose }}
        />
        <ActionButton
          data={{
            label: 'Salvar',
            loadingLabel: model.state.isCreatingStatus ? 'Cadastrando situação…' : 'Salvando…',
          }}
          ui={{ variant: 'primary' }}
          state={{ isLoading: model.state.isSubmitting }}
          actions={{ onClick: model.actions.onSubmit }}
        />
      </div>
    </form>
  </DialogContent>
</Dialog>
