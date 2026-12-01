<!--
  @component
  CADASTRAR OU EDITAR DESCARTE (Infraestrutura) — permite descartar um computador do inventário,
  dar baixa de descarte em uma peça do depósito ou registrar/editar um item livre, com vínculo
  opcional a chamado, máquina ou peça do depósito.

  Função pura de props: valida os campos na tela e entrega o payload pronto em `actions.onConfirm`
  (criação) ou `actions.onUpdateManual` (edição de item livre).

  - `data`: listas `computers`, `parts`, `tickets`, além de `editing` (edição) ou `defaults` (atalho).
  - `state`: `isOpen`, `isConfirming`, `isLoadingOptions`, `error`.
  - `actions`: `onConfirm(input)`, `onUpdateManual(id, patch)` e `onCancel`.
-->
<script lang="ts" module>
  import {
    DISPOSAL_ORIGINS,
    DISPOSAL_ORIGIN_LABELS,
    DISPOSAL_TYPES,
    DISPOSAL_TYPE_LABELS,
    disposalTypeHint,
    disposalTypeTone,
    type DisposalOrigin,
    type DisposalType,
  } from '@template/shared/domain/disposal.util';
  import {
    PART_CATEGORIES,
    partCategoryLabel,
    type PartCategory,
  } from '@template/shared/domain/part-catalog.util';
  import {
    DISPOSAL_ITEM_REASON_MAX_LENGTH,
    DISPOSAL_MAX_QUANTITY,
    type CreateDisposalInput,
    type DisposalEntry,
    type UpdateManualDisposalInput,
  } from '@template/shared/schemas/disposal.schema';

  import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
  import { type AzuosComputerSearchOption } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
  import { type AzuosPartSearchOption } from '$lib/components/azuos-part-search-field/azuos-part-search-field.svelte';
  import { type AzuosTicketSearchOption } from '$lib/components/azuos-ticket-search-field/azuos-ticket-search-field.svelte';

  export type AzuosDisposalDialogDefaults = {
    origin?: DisposalOrigin;
    computerId?: number;
    partId?: number;
    ticketId?: number;
    lockOrigin?: boolean;
  };

  export type AzuosDisposalDialogProps = {
    data: {
      computers: AzuosComputerSearchOption[];
      parts: AzuosPartSearchOption[];
      tickets: AzuosTicketSearchOption[];
      categories?: AzuosComboboxFieldOption[];
      editing?: DisposalEntry | null;
      defaults?: AzuosDisposalDialogDefaults;
    };
    state?: {
      isOpen?: boolean;
      isConfirming?: boolean;
      isLoadingOptions?: boolean;
      isCreatingCategory?: boolean;
      error?: string | null;
      categoryError?: string | null;
    };
    actions: {
      onConfirm: (input: CreateDisposalInput) => void;
      onUpdateManual?: (id: number, input: UpdateManualDisposalInput) => void;
      onCreateCategory?: (name: string) => Promise<string | undefined | void> | string | void;
      onCancel: () => void;
    };
  };

  type DisposalFormDraft = {
    origin: DisposalOrigin;
    computerId: string;
    partId: string;
    ticketId: string;
    name: string;
    category: PartCategory;
    quantity: string;
    type: DisposalType;
    reason: string;
  };

  type DisposalFormErrors = {
    computer?: string;
    part?: string;
    name?: string;
    quantity?: string;
    reason?: string;
  };

  const ORIGIN_OPTIONS = DISPOSAL_ORIGINS.map((origin) => ({
    value: origin,
    label: DISPOSAL_ORIGIN_LABELS[origin],
  }));

  const TYPE_OPTIONS = DISPOSAL_TYPES.map((type) => ({
    value: type,
    label: DISPOSAL_TYPE_LABELS[type],
    tone: disposalTypeTone(type),
  }));

  const CATEGORY_OPTIONS = PART_CATEGORIES.map((category) => ({
    value: category,
    label: partCategoryLabel(category),
  }));

  function quantityErrorOf(raw: string, maxStock?: number): string | undefined {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return 'Informe uma quantidade inteira';
    const qty = Number(trimmed);
    if (qty < 1) return 'A quantidade precisa ser pelo menos 1';
    if (qty > DISPOSAL_MAX_QUANTITY) return `A quantidade pode ir até ${DISPOSAL_MAX_QUANTITY}`;
    if (maxStock !== undefined && qty > maxStock) {
      return maxStock === 0
        ? 'Esta peça está sem saldo na prateleira'
        : `Só há ${maxStock} disponível no depósito`;
    }

    return undefined;
  }

  function validateDraft(
    draft: DisposalFormDraft,
    parts: readonly AzuosPartSearchOption[],
  ): DisposalFormErrors {
    const errors: DisposalFormErrors = {};
    if (!draft.reason.trim()) errors.reason = 'Diga por que o item saiu de uso';

    if (draft.origin === 'computer') {
      if (!draft.computerId) errors.computer = 'Escolha a máquina para descartar';
      return errors;
    }
    if (draft.origin === 'part') {
      const chosen = parts.find((part) => part.value === draft.partId);
      if (!chosen) errors.part = 'Escolha a peça do depósito';
      const qtyError = quantityErrorOf(draft.quantity, chosen?.balance);
      if (qtyError) errors.quantity = qtyError;
      return errors;
    }
    if (!draft.name.trim()) errors.name = 'Informe o nome do item descartado';
    const qtyError = quantityErrorOf(draft.quantity);
    if (qtyError) errors.quantity = qtyError;

    return errors;
  }

  function optionalNumber(raw: string): number | null {
    return raw ? Number(raw) : null;
  }

  function idString(value: number | null | undefined): string {
    return value ? String(value) : '';
  }

  function categoryOf(raw: string | null | undefined): PartCategory {
    const trimmed = raw?.trim();

    return trimmed || 'other';
  }

  function draftFromEditing(entry: DisposalEntry): DisposalFormDraft {
    return {
      origin: 'manual',
      computerId: idString(entry.computerId),
      partId: idString(entry.partId),
      ticketId: idString(entry.ticketId),
      name: entry.name,
      category: categoryOf(entry.category),
      quantity: String(entry.quantity),
      type: entry.type,
      reason: entry.reason ?? '',
    };
  }

  function draftFromDefaults(defaults?: AzuosDisposalDialogDefaults): DisposalFormDraft {
    return {
      origin: defaults?.origin ?? 'computer',
      computerId: idString(defaults?.computerId),
      partId: idString(defaults?.partId),
      ticketId: idString(defaults?.ticketId),
      name: '',
      category: 'other',
      quantity: '1',
      type: 'defect',
      reason: '',
    };
  }

  function initialDraftOf(
    editing: DisposalEntry | null | undefined,
    defaults: AzuosDisposalDialogDefaults | undefined,
  ): DisposalFormDraft {
    return editing ? draftFromEditing(editing) : draftFromDefaults(defaults);
  }

  /**
   * Identidade estável da sessão aberta do diálogo: só muda ao abrir/fechar ou trocar o item
   * editado, nunca quando listas assíncronas (`computers`, `parts`, `tickets`, `categories`)
   * recarregam em segundo plano.
   */
  function sessionKeyOf(
    editing: DisposalEntry | null | undefined,
    defaults: AzuosDisposalDialogDefaults | undefined,
  ): string {
    if (editing) return `edit:${editing.key}`;

    return [
      'create',
      defaults?.origin ?? '',
      defaults?.computerId ?? '',
      defaults?.partId ?? '',
      defaults?.ticketId ?? '',
    ].join(':');
  }

  function toManualUpdatePayload(draft: DisposalFormDraft): UpdateManualDisposalInput {
    return {
      name: draft.name.trim(),
      category: draft.category,
      quantity: Number(draft.quantity),
      type: draft.type,
      reason: draft.reason.trim(),
      computerId: optionalNumber(draft.computerId),
      partId: optionalNumber(draft.partId),
      ticketId: optionalNumber(draft.ticketId),
    };
  }

  function toPayload(draft: DisposalFormDraft): CreateDisposalInput {
    const common = {
      type: draft.type,
      reason: draft.reason.trim(),
      ticketId: optionalNumber(draft.ticketId),
    };
    if (draft.origin === 'computer') {
      return { origin: 'computer', computerId: Number(draft.computerId), ...common };
    }
    if (draft.origin === 'part') {
      return {
        origin: 'part',
        partId: Number(draft.partId),
        quantity: Number(draft.quantity),
        computerId: optionalNumber(draft.computerId),
        ...common,
      };
    }

    return {
      origin: 'manual',
      name: draft.name.trim(),
      category: draft.category,
      quantity: Number(draft.quantity),
      computerId: optionalNumber(draft.computerId),
      partId: optionalNumber(draft.partId),
      ...common,
    };
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ComboboxField from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
  import ComputerSearchField from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
  import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '$lib/components/azuos-dialog/azuos-dialog';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import OptionPicker from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
  import PartSearchField from '$lib/components/azuos-part-search-field/azuos-part-search-field.svelte';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import SegmentedControl from '$lib/components/azuos-segmented-control/azuos-segmented-control.svelte';
  import TextAreaField from '$lib/components/azuos-text-area-field/azuos-text-area-field.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import TicketSearchField from '$lib/components/azuos-ticket-search-field/azuos-ticket-search-field.svelte';

  let { data, state: dialogState, actions }: AzuosDisposalDialogProps = $props();

  let origin = $state<DisposalOrigin>('computer');
  let computerId = $state('');
  let partId = $state('');
  let ticketId = $state('');
  let name = $state('');
  let category = $state<PartCategory>('other');
  let quantity = $state('1');
  let type = $state<DisposalType>('defect');
  let reason = $state('');
  let hasTried = $state(false);

  const openKey = $derived(
    dialogState?.isOpen ? sessionKeyOf(data.editing, data.defaults) : null,
  );
  let lastOpenKey: string | null = null;

  /* Só inicializa ao abrir uma nova sessão (ou trocar de item em edição). Ler `data.editing` e
     `data.defaults` fora de `untrack` fazia qualquer refetch em segundo plano reiniciar a aba
     para "Inventário" e apagar o que a pessoa digitou. */
  $effect(() => {
    const currentKey = openKey;
    if (!currentKey) {
      lastOpenKey = null;
      return;
    }
    if (currentKey === lastOpenKey) return;
    lastOpenKey = currentKey;

    const initial = untrack(() => initialDraftOf(data.editing, data.defaults));
    origin = initial.origin;
    computerId = initial.computerId;
    partId = initial.partId;
    ticketId = initial.ticketId;
    name = initial.name;
    category = initial.category;
    quantity = initial.quantity;
    type = initial.type;
    reason = initial.reason;
    hasTried = false;
  });

  const isEditing = $derived(Boolean(data.editing));
  const hideOriginSwitch = $derived(isEditing || Boolean(data.defaults?.lockOrigin));

  const draft = $derived<DisposalFormDraft>({
    origin,
    computerId,
    partId,
    ticketId,
    name,
    category,
    quantity,
    type,
    reason,
  });

  const errors = $derived<DisposalFormErrors>(hasTried ? validateDraft(draft, data.parts) : {});
  const isDisabled = $derived(Boolean(dialogState?.isConfirming));

  const categoryOptions = $derived.by(() => {
    const base = data.categories && data.categories.length > 0 ? data.categories : CATEGORY_OPTIONS;
    if (!category || base.some((option) => option.value === category)) return base;

    return [...base, { value: category, label: partCategoryLabel(category) }];
  });

  function changeOrigin(next: string): void {
    origin = next as DisposalOrigin;
    hasTried = false;
  }

  async function handleCreateCategory(typed: string): Promise<void> {
    const created = await actions.onCreateCategory?.(typed);
    category = created || typed;
  }

  function confirm(): void {
    hasTried = true;
    const found = validateDraft(draft, data.parts);
    if (Object.keys(found).length > 0) return;

    if (data.editing) {
      actions.onUpdateManual?.(data.editing.recordId, toManualUpdatePayload(draft));
      return;
    }

    actions.onConfirm(toPayload(draft));
  }
</script>

<Dialog
  open={dialogState?.isOpen ?? false}
  onOpenChange={(isOpen: boolean) => (isOpen ? undefined : actions.onCancel())}
>
  <DialogContent showCloseButton={false} class="sm:max-w-xl">
    <DialogHeader>
      <DialogTitle>{isEditing ? 'Editar item descartado' : 'Cadastrar descarte'}</DialogTitle>
      <DialogDescription>
        {#if isEditing}
          Corrija os dados ou vínculos deste item livre. A alteração fica registrada no histórico.
        {:else}
          Escolha se o item vem do inventário, do depósito ou é um item livre. Nada é apagado do histórico.
        {/if}
      </DialogDescription>
    </DialogHeader>

    <fieldset class="flex flex-col gap-4 border-0 p-0">
      <legend class="sr-only">O que vai para o descarte</legend>

      {#if !hideOriginSwitch}
        <div class="flex flex-col gap-1.5">
          <span class="text-ink-700 text-sm font-medium">Origem</span>
          <SegmentedControl
            data={{ value: origin, options: ORIGIN_OPTIONS }}
            ui={{ ariaLabel: 'Origem do descarte' }}
            state={{ isDisabled }}
            actions={{ onChange: changeOrigin }}
          />
        </div>
      {/if}

      {#if origin === 'computer'}
        <div class="flex flex-col gap-1.5">
          <span class="text-ink-700 text-sm font-medium">Máquina</span>
          <ComputerSearchField
            data={{ value: computerId, options: data.computers }}
            ui={{
              ariaLabel: 'Máquina para descarte',
              placeholder: 'Escolha a máquina',
              dialogTitle: 'Escolher a máquina para descarte',
              searchPlaceholder: 'Buscar máquina…',
            }}
            state={{ isDisabled: isDisabled || dialogState?.isLoadingOptions }}
            actions={{ onChange: (value: string) => (computerId = value) }}
          />
          {#if errors.computer}
            <p class="text-destructive text-xs" role="alert">{errors.computer}</p>
          {/if}
        </div>
      {:else if origin === 'part'}
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_7.5rem]">
          <div class="flex flex-col gap-1.5">
            <span class="text-ink-700 text-sm font-medium">Peça do depósito</span>
            <PartSearchField
              data={{ value: partId, options: data.parts }}
              ui={{
                ariaLabel: 'Peça do depósito',
                placeholder: 'Escolha a peça',
                dialogTitle: 'Escolher peça do depósito para descarte',
                searchPlaceholder: 'Nome da peça, categoria ou condição…',
              }}
              state={{
                isDisabled,
                isLoading: dialogState?.isLoadingOptions,
                isInvalid: Boolean(errors.part),
              }}
              actions={{ onChange: (value: string) => (partId = value) }}
            />
            {#if errors.part}
              <p class="text-destructive text-xs" role="alert">{errors.part}</p>
            {/if}
          </div>

          <TextField
            data={{ label: 'Quantidade', name: 'disposalQuantity', value: quantity }}
            ui={{ inputMode: 'numeric' }}
            state={{ isDisabled, error: errors.quantity ?? null }}
            actions={{ onChange: (value: string) => (quantity = value) }}
          />
        </div>
      {:else}
        <TextField
          data={{
            label: 'Item descartado',
            name: 'disposalItemName',
            value: name,
            placeholder: 'Ex: Fonte ATX 500W, Cabo HDMI, Monitor antigo',
          }}
          state={{ isDisabled, error: errors.name ?? null }}
          actions={{ onChange: (value: string) => (name = value) }}
        />

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_7.5rem]">
          <div class="flex flex-col gap-1.5">
            <span class="text-ink-700 text-sm font-medium">Categoria</span>
            <ComboboxField
              data={{ value: category, options: categoryOptions }}
              ui={{
                ariaLabel: 'Categoria do item',
                placeholder: 'Escolha ou cadastre uma categoria',
                searchPlaceholder: 'Buscar ou cadastrar categoria…',
                createLabel: 'Cadastrar',
                emptyLabel: 'Nenhuma categoria encontrada',
              }}
              state={{
                isDisabled: isDisabled || dialogState?.isCreatingCategory,
                isInvalid: Boolean(dialogState?.categoryError),
              }}
              actions={{
                onChange: (value: string) => (category = value),
                onCreate: actions.onCreateCategory ? handleCreateCategory : undefined,
              }}
            />
            {#if dialogState?.isCreatingCategory}
              <p class="text-muted-foreground text-xs" role="status">Cadastrando categoria…</p>
            {/if}
            {#if dialogState?.categoryError}
              <p class="text-destructive text-xs" role="alert">{dialogState.categoryError}</p>
            {/if}
          </div>

          <TextField
            data={{ label: 'Quantidade', name: 'disposalManualQuantity', value: quantity }}
            ui={{ inputMode: 'numeric' }}
            state={{ isDisabled, error: errors.quantity ?? null }}
            actions={{ onChange: (value: string) => (quantity = value) }}
          />
        </div>
      {/if}
    </fieldset>

    <fieldset class="flex flex-col gap-4 border-0 p-0">
      <legend class="sr-only">Motivo e vínculos</legend>

      <div class="flex flex-col gap-1.5">
        <span class="text-ink-700 text-sm font-medium">Tipo de descarte</span>
        <OptionPicker
          data={{ value: type, options: TYPE_OPTIONS }}
          ui={{ ariaLabel: 'Tipo de descarte', fullWidth: true }}
          state={{ isDisabled }}
          actions={{ onChange: (value: string) => (type = value as DisposalType) }}
        />
        <span class="text-muted-foreground text-xs">{disposalTypeHint(type)}</span>
      </div>

      <TextAreaField
        data={{
          label: 'Motivo',
          name: 'disposalReason',
          value: reason,
          placeholder: 'Ex: placa queimada, tela trincada, sem conserto',
          maxLength: DISPOSAL_ITEM_REASON_MAX_LENGTH,
        }}
        state={{ error: errors.reason ?? null, isDisabled }}
        actions={{ onChange: (value: string) => (reason = value) }}
      />

      <div class="flex flex-col gap-1.5">
        <span class="text-ink-700 text-sm font-medium">Chamado vinculado (opcional)</span>
        <TicketSearchField
          data={{
            value: ticketId,
            options: data.tickets,
            extraOption: { value: '', label: '(Sem chamado vinculado)' },
          }}
          ui={{
            ariaLabel: 'Chamado vinculado',
            placeholder: '(Sem chamado vinculado)',
            dialogTitle: 'Vincular um chamado ao descarte',
            searchPlaceholder: 'Protocolo, descrição ou responsável…',
          }}
          state={{ isDisabled, isLoading: dialogState?.isLoadingOptions }}
          actions={{ onChange: (value: string) => (ticketId = value) }}
        />
      </div>

      {#if origin !== 'computer'}
        <div class="flex flex-col gap-1.5">
          <span class="text-ink-700 text-sm font-medium">Máquina relacionada (opcional)</span>
          <ComputerSearchField
            data={{
              value: computerId,
              options: data.computers,
              extraOption: { value: '', label: '(Sem máquina vinculada)' },
            }}
            ui={{
              ariaLabel: 'Máquina relacionada',
              placeholder: '(Sem máquina vinculada)',
              dialogTitle: 'Vincular uma máquina ao descarte',
              searchPlaceholder: 'Buscar máquina…',
            }}
            state={{ isDisabled: isDisabled || dialogState?.isLoadingOptions }}
            actions={{ onChange: (value: string) => (computerId = value) }}
          />
        </div>
      {/if}

      {#if origin === 'manual'}
        <div class="flex flex-col gap-1.5">
          <span class="text-ink-700 text-sm font-medium">Peça do depósito relacionada (opcional)</span>
          <PartSearchField
            data={{
              value: partId,
              options: data.parts,
              extraOption: { value: '', label: '(Sem vínculo com o depósito)' },
            }}
            ui={{
              ariaLabel: 'Peça do depósito relacionada',
              placeholder: '(Sem vínculo com o depósito)',
              dialogTitle: 'Vincular uma peça do depósito ao descarte',
              searchPlaceholder: 'Nome da peça, categoria ou condição…',
            }}
            state={{ isDisabled, isLoading: dialogState?.isLoadingOptions }}
            actions={{ onChange: (value: string) => (partId = value) }}
          />
        </div>
      {/if}
    </fieldset>

    {#if dialogState?.error}
      <ErrorState data={{ message: dialogState.error }} ui={{ variant: 'inline' }} />
    {/if}

    <DialogFooter>
      <ActionButton
        data={{ label: 'Cancelar' }}
        ui={{ variant: 'secondary' }}
        state={{ isDisabled }}
        actions={{ onClick: actions.onCancel }}
      />
      <ActionButton
        data={{
          label: isEditing ? 'Salvar alterações' : 'Cadastrar descarte',
          loadingLabel: 'Salvando…',
        }}
        ui={{ variant: isEditing ? 'primary' : 'danger', className: 'sm:w-auto' }}
        state={{ isLoading: dialogState?.isConfirming }}
        actions={{ onClick: confirm }}
      />
    </DialogFooter>
  </DialogContent>
</Dialog>
