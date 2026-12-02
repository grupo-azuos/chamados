<!--
  @component
  O formulário de cadastrar peça e o de corrigir o cadastro dela, num modal.

  Função pura de props: o valor e o erro de cada campo chegam prontos (`FormFieldState`). Por isso
  o modal abre no Storybook preenchido, com erro ou enviando — sem servidor e sem biblioteca de
  formulário no meio.

  **A quantidade só aparece no cadastro.** Depois, o saldo só se move por entrada e saída: um campo
  de quantidade na edição seria um jeito de reescrever o estoque sem deixar linha no extrato.

  - `data`: o modo (`create` ou `edit`) e os campos (nome, categoria, condição, quantidade inicial).
  - `state`: aberto, enviando e o erro do envio.
  - `actions`: `onChange` e `onBlur` por campo, `onSubmit` e `onClose`.
-->
<script lang="ts" module>
  import {
    PART_CATEGORIES,
    PART_CATEGORY_LABELS,
    PART_CONDITIONS,
    PART_CONDITION_LABELS,
    partCategoryLabel,
    partConditionTone,
  } from '@template/shared/domain/part-catalog.util';

  import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
  import { type FormFieldState } from '$lib/types/form-field.type';

  export type PartFormField = 'name' | 'category' | 'condition' | 'initialQuantity';

  export type AzuosPartFormDialogProps = {
    data: {
      mode: 'create' | 'edit';
      fields: Record<PartFormField, FormFieldState>;
      categoryOptions?: AzuosComboboxFieldOption[];
    };
    state: {
      isOpen: boolean;
      isSubmitting?: boolean;
      isCreatingCategory?: boolean;
      error?: string | null;
      categoryError?: string | null;
    };
    actions: {
      onChange: (field: PartFormField, value: string) => void;
      onBlur: (field: PartFormField) => void;
      onCreateCategory?: (name: string) => void;
      onSubmit: () => void;
      onClose: () => void;
    };
  };

  const CATEGORY_OPTIONS = PART_CATEGORIES.map((category) => ({
    value: category,
    label: PART_CATEGORY_LABELS[category] ?? category,
  }));

  const CONDITION_OPTIONS = PART_CONDITIONS.map((condition) => ({
    value: condition,
    label: PART_CONDITION_LABELS[condition],
    tone: partConditionTone(condition),
  }));
</script>

<script lang="ts">
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '$lib/components/ui/dialog';
  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ComboboxField from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import OptionPicker from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
  import SubmitButton from '$lib/components/azuos-submit-button/azuos-submit-button.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';

  let { data, state: dialogState, actions }: AzuosPartFormDialogProps = $props();

  const isEdit = $derived(data.mode === 'edit');
  const fields = $derived(data.fields);
  const categoryOptions = $derived.by(() => {
    const base =
      data.categoryOptions && data.categoryOptions.length > 0
        ? data.categoryOptions
        : CATEGORY_OPTIONS;
    const current = fields.category.value;
    if (!current || base.some((option) => option.value === current)) return base;

    return [...base, { value: current, label: partCategoryLabel(current) }];
  });

  function handleSubmit(event: SubmitEvent): void {
    event.preventDefault();
    actions.onSubmit();
  }
</script>

<Dialog
  open={dialogState.isOpen}
  onOpenChange={(isOpen: boolean) => (isOpen ? undefined : actions.onClose())}
>
  <DialogContent>
    <form novalidate class="flex flex-col gap-4.5" onsubmit={handleSubmit}>
      <!-- O cabeçalho da casa: título e descrição, sem selo de ícone desenhado à mão. -->
      <DialogHeader>
        <DialogTitle>{isEdit ? 'Corrigir peça' : 'Cadastrar peça'}</DialogTitle>
        <DialogDescription>
          {isEdit
          ? 'Descrição, categoria e condição. O saldo muda por entrada e saída.'
          : 'O que é a peça e quantas existem hoje na prateleira.'}
        </DialogDescription>
      </DialogHeader>

      <TextField
        data={{
          label: 'O que é a peça',
          name: 'name',
          value: fields.name.value,
          placeholder: 'Ex: SSD 240 GB Kingston, Monitor 22 polegadas',
        }}
        state={{
          error: fields.name.error,
          isDisabled: dialogState.isSubmitting,
          isAutoFocused: true,
        }}
        actions={{
          onChange: (value: string) => actions.onChange('name', value),
          onBlur: () => actions.onBlur('name'),
        }}
      />

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div class="flex flex-col gap-1.5">
          <span class="text-ink-700 text-sm font-medium">Categoria</span>
          <ComboboxField
            data={{ value: fields.category.value, options: categoryOptions }}
            ui={{
              ariaLabel: 'Categoria',
              placeholder: 'Escolha ou cadastre uma categoria',
              searchPlaceholder: 'Buscar ou cadastrar categoria…',
              createLabel: 'Cadastrar',
              emptyLabel: 'Nenhuma categoria encontrada',
              className: 'w-full',
            }}
            state={{
              isDisabled: dialogState.isSubmitting || dialogState.isCreatingCategory,
              isInvalid: Boolean(fields.category.error || dialogState.categoryError),
            }}
            actions={{
              onChange: (value: string) => actions.onChange('category', value),
              onCreate: actions.onCreateCategory,
            }}
          />
          {#if dialogState.isCreatingCategory}
            <p class="text-muted-foreground text-xs" role="status">Cadastrando categoria…</p>
          {/if}
          {#if fields.category.error || dialogState.categoryError}
            <p class="text-destructive text-xs" role="alert">
              {fields.category.error ?? dialogState.categoryError}
            </p>
          {/if}
        </div>

        <div class="flex flex-col gap-1.5">
          <span class="text-ink-700 text-sm font-medium">Condição</span>
          <OptionPicker
            data={{ value: fields.condition.value, options: CONDITION_OPTIONS }}
            ui={{ ariaLabel: 'Condição', fullWidth: true }}
            state={{ isDisabled: dialogState.isSubmitting }}
            actions={{ onChange: (value: string) => actions.onChange('condition', value) }}
          />
        </div>
      </div>

      {#if !isEdit}
        <div class="flex flex-col gap-1.5">
          <TextField
            data={{
              label: 'Quantas existem hoje',
              name: 'initialQuantity',
              value: fields.initialQuantity.value,
              placeholder: 'Deixe em branco se a prateleira está vazia',
            }}
            state={{ error: fields.initialQuantity.error, isDisabled: dialogState.isSubmitting }}
            actions={{
              onChange: (value: string) => actions.onChange('initialQuantity', value),
              onBlur: () => actions.onBlur('initialQuantity'),
            }}
          />
          <p class="text-muted-foreground text-xs">
            Isso entra como a primeira entrada no histórico da peça.
          </p>
        </div>
      {/if}

      {#if dialogState.error}
        <ErrorState data={{ message: dialogState.error }} ui={{ variant: 'inline' }} />
      {/if}

      <DialogFooter>
        <ActionButton
          data={{ label: 'Cancelar' }}
          ui={{ variant: 'secondary' }}
          state={{ isDisabled: dialogState.isSubmitting }}
          actions={{ onClick: actions.onClose }}
        />
        <SubmitButton
          data={{ label: isEdit ? 'Salvar' : 'Cadastrar peça', loadingLabel: 'Salvando…' }}
          ui={{ className: 'sm:w-auto' }}
          state={{ isLoading: dialogState.isSubmitting }}
        />
      </DialogFooter>
    </form>
  </DialogContent>
</Dialog>
