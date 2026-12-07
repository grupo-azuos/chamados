<!--
  @component
  CRIAR OU EDITAR UM ITEM DA AGENDA do módulo Sistema, num diálogo largo: um compromisso (marcado
  para acontecer) ou um registro (o que já foi feito).

  O tipo muda o texto e os campos: o compromisso tem data, início e fim; o registro marca só data e
  hora. Os outros campos são título, categoria, sistema vinculado (só quando há sistemas), cor na
  agenda e descrição. As oito cores (`SWATCHES`) têm cada uma o seu token, e a bolinha do seletor e
  o cartão do calendário saem da mesma linha: o que a pessoa escolhe aqui é o que ela vê na semana.
  Na edição, aparece "Excluir" no rodapé quando `onDelete` é passada.

  Recebe o view-model do formulário pronto (`use-software-schedule-form`): valores, erros, envio e
  as ações de mudar, sair do campo e salvar vêm dele.

  - `open` (bindable), `model` e `projects`.
  - Exclusão: `onDelete`, `isDeleting` e `deleteError`.
  - `onClose`: cancelar ou fechar.
-->
<script lang="ts" module>
  /**
   * As cores da agenda — as OITO que o compromisso pode guardar, cada uma com o seu próprio
   * token (`--tag-*`). A bolinha (`dotClass`) e o cartão do calendário (`surfaceClass`) saem
   * da MESMA linha: o que a pessoa escolhe aqui é o que ela vê na semana.
   *
   * Antes o calendário só tinha os seis tons de estado, e "Rosa" saía amarelo no seletor e
   * vermelho na agenda, e "Roxo" e "Índigo" eram a mesma cor.
   *
   * A ordem é a do arco-íris (frias → quentes → neutra): procurar uma cor numa fileira
   * ordenada é mais rápido que numa embaralhada.
   */
  export const SWATCHES = [
    { value: 'blue', label: 'Azul', dotClass: 'bg-info', surfaceClass: 'bg-info-soft' },
    { value: 'indigo', label: 'Índigo', dotClass: 'bg-primary', surfaceClass: 'bg-primary-soft' },
    { value: 'purple', label: 'Roxo', dotClass: 'bg-chart-5', surfaceClass: 'bg-muted' },
    { value: 'rose', label: 'Rosa', dotClass: 'bg-chart-4', surfaceClass: 'bg-destructive-soft' },
    { value: 'red', label: 'Vermelho', dotClass: 'bg-destructive', surfaceClass: 'bg-destructive-soft' },
    { value: 'amber', label: 'Amarelo', dotClass: 'bg-warning', surfaceClass: 'bg-warning-soft' },
    { value: 'green', label: 'Verde', dotClass: 'bg-success', surfaceClass: 'bg-success-soft' },
    {
      value: 'neutral',
      label: 'Grafite',
      dotClass: 'bg-muted-foreground',
      surfaceClass: 'bg-muted',
    },
  ] as const;

  export type ScheduleSwatch = (typeof SWATCHES)[number];

  /** A cor guardada — Azul quando ela é desconhecida (o padrão de quem não escolheu). */
  export function swatchOf(color: string): ScheduleSwatch {
    return SWATCHES.find((swatch) => swatch.value === color) ?? SWATCHES[0];
  }
</script>

<script lang="ts">
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import {
    SCHEDULE_EVENT_CATEGORIES,
    SCHEDULE_EVENT_CATEGORY_LABELS,
    SCHEDULE_EVENT_KIND_LABELS,
  } from '@template/shared/domain/software-project.util';
  import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import Check from '@lucide/svelte/icons/check';
  import CircleCheckBig from '@lucide/svelte/icons/circle-check-big';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import type { Snippet } from 'svelte';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '$lib/components/azuos-dialog/azuos-dialog';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import OptionPicker from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
  import ProjectSearchField from '../azuos-schedule-project-search-field/azuos-schedule-project-search-field.svelte';
  import SubmitButton from '$lib/components/azuos-submit-button/azuos-submit-button.svelte';
  import TextAreaField from '$lib/components/azuos-text-area-field/azuos-text-area-field.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import DatePicker from '$lib/components/azuos-date-picker/azuos-date-picker.svelte';
  import { type SoftwareScheduleFormModel } from '$lib/hooks/use-software-schedule-form/use-software-schedule-form.svelte';

  let {
    open = $bindable(false),
    model,
    projects = [],
    onDelete,
    deleteError = null,
    isDeleting = false,
    onClose,
    tasksSection,
  }: {
    open: boolean;
    model: SoftwareScheduleFormModel;
    projects?: SoftwareProject[];
    onDelete?: () => void;
    deleteError?: string | null;
    isDeleting?: boolean;
    onClose: () => void;
    tasksSection?: Snippet;
  } = $props();

  const isEdit = $derived(model.data.mode === 'edit');
  const isRecord = $derived(model.data.fields.kind.value === 'record');
  const kindLabel = $derived(isRecord ? 'Registro' : 'Compromisso');

  /* O texto muda com o tipo: o compromisso é marcado para acontecer; o registro conta o que
     já foi feito. */
  const title = $derived(`${isEdit ? 'Editar' : 'Novo'} ${kindLabel}`);
  const description = $derived.by(() => {
    if (isRecord) return 'Registre algo que você fez, como um sistema enviado para revisão.';
    if (isEdit) return 'Atualize as informações do agendamento técnico no cronograma.';

    return 'Agende um deploy, reunião, manutenção ou marco de desenvolvimento.';
  });

  const kindOptions = [
    { value: 'appointment', label: SCHEDULE_EVENT_KIND_LABELS.appointment, icon: CalendarDays },
    { value: 'record', label: SCHEDULE_EVENT_KIND_LABELS.record, icon: CircleCheckBig },
  ];
  const id = $props.id();
  const dateId = `${id}-date`;
  const dateErrorId = `${dateId}-error`;

  const categoryOptions = SCHEDULE_EVENT_CATEGORIES.map((cat) => ({
    value: cat,
    label: SCHEDULE_EVENT_CATEGORY_LABELS[cat],
  }));

  function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    model.actions.onSubmit();
  }
</script>

<Dialog {open} onOpenChange={(isOpen) => !isOpen && onClose()}>
  <!-- Mais larga que o padrão para os campos irem lado a lado, e a janela caber na altura da
       tela sem rolar. -->
  <DialogContent class="sm:max-w-2xl">
    <DialogHeader class="gap-1.5">
      <DialogTitle class="text-lg font-semibold tracking-tight">{title}</DialogTitle>
      <DialogDescription class="text-xs text-muted-foreground">{description}</DialogDescription>
    </DialogHeader>

    {#if model.state.error}
      <ErrorState
        data={{ title: `Não foi possível salvar o ${kindLabel.toLowerCase()}`, message: model.state.error }}
        ui={{ variant: 'inline' }}
      />
    {/if}

    {#if deleteError}
      <ErrorState data={{ message: deleteError }} ui={{ variant: 'inline' }} />
    {/if}
    <form novalidate onsubmit={handleSubmit} class="flex flex-col gap-3.5">
      <!-- Os campos em dois grupos (Lei de Miller): o que é, e quando — mais a descrição. -->
      <fieldset class="flex flex-col gap-3.5">
      <legend class="text-muted-foreground mb-2 text-sm font-medium">O que é</legend>
      <div class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-foreground">Tipo</span>
        <OptionPicker
          data={{ value: model.data.fields.kind.value, options: kindOptions }}
          ui={{ ariaLabel: 'Tipo do item na agenda', fullWidth: true }}
          state={{ isDisabled: model.state.isSubmitting }}
          actions={{ onChange: (val) => model.actions.onChange('kind', val) }}
        />
      </div>

      <TextField
        data={{
          label: `Título do ${kindLabel.toLowerCase()}`,
          name: 'title',
          value: model.data.fields.title.value,
          placeholder: isRecord
            ? 'Ex: Sistema enviado para revisão'
            : 'Ex: Deploy Portal v2, Standup, Homologação',
          isRequired: true,
        }}
        state={{
          error: model.data.fields.title.error,
          isDisabled: model.state.isSubmitting,
        }}
        actions={{
          onChange: (val: string) => model.actions.onChange('title', val),
          onBlur: () => model.actions.onBlur('title'),
        }}
      />

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-foreground">Categoria</span>
          <OptionPicker
            data={{
              value: model.data.fields.category.value,
              options: categoryOptions,
            }}
            ui={{
              ariaLabel: `Categoria do ${kindLabel.toLowerCase()}`,
              fullWidth: true,
              mode: 'combobox',
              searchPlaceholder: 'Buscar categoria…',
            }}
            actions={{
              onChange: (val) => model.actions.onChange('category', val),
            }}
          />
        </div>

        {#if projects.length > 0}
          <div class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-foreground">Sistema vinculado (opcional)</span>
            <ProjectSearchField
              data={{
                value: model.data.fields.projectId.value ?? '',
                projects,
                extraOption: { value: '', label: '(Nenhum)' },
              }}
              ui={{
                ariaLabel: 'Sistema vinculado',
                placeholder: '(Nenhum)',
                dialogTitle: `Vincular um sistema ao ${kindLabel.toLowerCase()}`,
              }}
              state={{ isDisabled: model.state.isSubmitting }}
              actions={{
                onChange: (val) => model.actions.onChange('projectId', val),
              }}
            />
          </div>
        {/if}
      </div>

      </fieldset>

      <fieldset class="flex flex-col gap-3.5">
      <legend class="text-muted-foreground mb-2 text-sm font-medium">Quando</legend>
      <!-- Data e horário numa linha só: no compromisso, Data · Início · Fim; no registro, que
           marca só o momento, Data · Hora. Empilhados, eram três linhas e a janela passava da
           altura da tela. -->
      <div class="grid grid-cols-1 gap-3 {isRecord ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}">
        <div class="flex min-w-0 flex-col gap-1.5">
          <label for={dateId} class="text-sm font-medium text-foreground">
            Data <span class="text-destructive" aria-hidden="true">*</span>
          </label>
          <DatePicker
            id={dateId}
            name="date"
            ariaLabel="Data"
            value={model.data.fields.date.value}
            disabled={model.state.isSubmitting}
            ariaInvalid={Boolean(model.data.fields.date.error)}
            ariaDescribedBy={model.data.fields.date.error ? dateErrorId : undefined}
            onValueChange={(value) => model.actions.onChange('date', value ?? '')}
            onBlur={() => model.actions.onBlur('date')}
          />
          {#if model.data.fields.date.error}
            <p id={dateErrorId} role="alert" class="text-xs font-medium text-destructive">
              {model.data.fields.date.error}
            </p>
          {/if}
        </div>

        <!-- A hora é o campo de texto do grupo no tipo `time`: o mesmo da tarefa. -->
        <TextField
          ui={{ type: 'time' }}
          data={{
            label: isRecord ? 'Hora' : 'Início',
            name: 'startTime',
            value: model.data.fields.startTime.value,
            isRequired: true,
          }}
          state={{
            error: model.data.fields.startTime.error,
            isDisabled: model.state.isSubmitting,
          }}
          actions={{
            onChange: (value) => model.actions.onChange('startTime', value),
            onBlur: () => model.actions.onBlur('startTime'),
          }}
        />

        {#if !isRecord}
          <TextField
            ui={{ type: 'time' }}
            data={{
              label: 'Fim',
              name: 'endTime',
              value: model.data.fields.endTime.value,
              isRequired: true,
            }}
            state={{
              error: model.data.fields.endTime.error,
              isDisabled: model.state.isSubmitting,
            }}
            actions={{
              onChange: (value) => model.actions.onChange('endTime', value),
              onBlur: () => model.actions.onBlur('endTime'),
            }}
          />
        {/if}
      </div>

      <!-- A cor numa linha só, sem caixa em volta: é um detalhe visual, não merece um bloco. -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-sm font-medium text-foreground">
          Cor na agenda
          <span class="font-normal text-muted-foreground">
            · {swatchOf(model.data.fields.color.value).label}
          </span>
        </span>
        <div class="flex flex-wrap items-center gap-0.5">
          {#each SWATCHES as swatch (swatch.value)}
            {@const isSelected = swatchOf(model.data.fields.color.value).value === swatch.value}
            <!-- Escolhida = o visto em cima da cor; anel colorido em volta é proibido no grupo. -->
            <button
              type="button"
              class="focus-visible:ring-ring flex size-10 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
              onclick={() => model.actions.onChange('color', swatch.value)}
              title={swatch.label}
              aria-label={swatch.label}
              aria-pressed={isSelected}
            >
              <span class="flex size-6 items-center justify-center rounded-full {swatch.dotClass}">
                {#if isSelected}
                  <Check class="text-background size-3.5" strokeWidth={3} aria-hidden="true" />
                {/if}
              </span>
            </button>
          {/each}
        </div>
      </div>

      </fieldset>

      <TextAreaField
        data={{
          label: 'Descrição',
          name: 'note',
          value: model.data.fields.note.value,
          placeholder: isRecord
            ? 'O que foi feito, para quem foi enviado, link da entrega…'
            : 'Detalhes da janela de manutenção, da reunião ou um link',
        }}
        ui={{ rows: 3 }}
        state={{
          error: model.data.fields.note.error,
          isDisabled: model.state.isSubmitting,
        }}
        actions={{
          onChange: (val: string) => model.actions.onChange('note', val),
          onBlur: () => model.actions.onBlur('note'),
        }}
      />

      {@render tasksSection?.()}

      <DialogFooter class="mt-1 flex items-center justify-between border-t border-border pt-3">
        <div>
          {#if isEdit && onDelete}
            <ActionButton
              data={{ label: `Excluir ${kindLabel.toLowerCase()}`, loadingLabel: 'Excluindo…' }}
              ui={{ variant: 'danger-soft', icon: Trash2 }}
              state={{ isLoading: isDeleting, isDisabled: model.state.isSubmitting }}
              actions={{ onClick: onDelete }}
            />
          {/if}
        </div>

        <div class="flex items-center gap-2">
          <ActionButton
            data={{ label: 'Cancelar' }}
            ui={{ variant: 'secondary' }}
            actions={{ onClick: onClose }}
          />
          <SubmitButton
            data={{ label: `Salvar ${kindLabel.toLowerCase()}`, loadingLabel: 'Salvando…' }}
            state={{ isLoading: model.state.isSubmitting }}
          />
        </div>
      </DialogFooter>
    </form>
  </DialogContent>
</Dialog>
