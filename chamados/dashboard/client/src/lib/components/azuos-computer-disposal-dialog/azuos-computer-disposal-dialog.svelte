<!--
  @component
  DESCARTAR UMA MÁQUINA — com motivo cadastrável (dinâmico, sem tipo fixo) e observação opcional.

  Explica que nada é apagado (a máquina vai para o Descarte com histórico, manutenções e peças, e
  pode voltar). O motivo é OBRIGATÓRIO e pode ser escolhido ou cadastrado ali mesmo no combobox; a
  observação é opcional.

  Função pura de props: o motivo e a observação saem no `onConfirm`. O componente não grava nada.
-->
<script lang="ts" module>
  import { disposalTypeLabel, type DisposalType } from '@template/shared/domain/disposal.util';
  import { DISPOSAL_REASON_MAX_LENGTH } from '@template/shared/schemas/computer.schema';

  import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
  import type { AzuosComputerSearchOption } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';

  export type AzuosComputerDisposalDialogProps = {
    data: {
      computerName?: string;
      computers?: AzuosComputerSearchOption[];
      reasons?: AzuosComboboxFieldOption[];
    };
    state?: {
      isOpen?: boolean;
      isConfirming?: boolean;
      isLoadingComputers?: boolean;
      isCreatingReason?: boolean;
      error?: string | null;
      reasonError?: string | null;
    };
    actions: {
      onConfirm: (input: { type: DisposalType; reason?: string | null; computerId?: number }) => void;
      onCreateReason?: (name: string) => Promise<string | undefined | void> | string | void;
      onCancel: () => void;
    };
  };
</script>

<script lang="ts">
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
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import TextAreaField from '$lib/components/azuos-text-area-field/azuos-text-area-field.svelte';

  let { data, state: dialogState, actions }: AzuosComputerDisposalDialogProps = $props();

  let type = $state<DisposalType>('');
  let reason = $state('');
  let computerId = $state('');
  let hasTried = $state(false);
  let wasOpen = false;

  const isOpen = $derived(Boolean(dialogState?.isOpen));

  /* Só limpa quando abre de verdade (false -> true), evitando que o polling ao vivo da ficha
     zere o que a pessoa já escolheu ou digitou. */
  $effect(() => {
    if (!isOpen) {
      wasOpen = false;
      return;
    }
    if (wasOpen) return;
    wasOpen = true;
    type = '';
    reason = '';
    computerId = '';
    hasTried = false;
  });

  const reasonOptions = $derived.by(() => {
    const base = data.reasons ?? [];
    if (!type || base.some((option) => option.value === type)) return base;

    return [...base, { value: type, label: disposalTypeLabel(type) }];
  });

  const typeError = $derived(
    hasTried && type.trim() === '' ? 'Escolha ou cadastre um motivo' : null,
  );

  async function handleCreateReason(typed: string): Promise<void> {
    const created = await actions.onCreateReason?.(typed);
    type = created || typed;
  }

  function confirm(): void {
    hasTried = true;
    if (type.trim() === '') return;
    if (data.computers && !data.computers.some((computer) => computer.value === computerId)) return;

    actions.onConfirm({
      type: type.trim(),
      reason: reason.trim() || null,
      ...(data.computers ? { computerId: Number(computerId) } : {}),
    });
  }
</script>

<Dialog
  open={isOpen}
  onOpenChange={(next: boolean) => (next ? undefined : actions.onCancel())}
>
  <DialogContent showCloseButton={false}>
    <DialogHeader>
      <DialogTitle>{data.computers ? 'Cadastrar descarte' : 'Descartar esta máquina?'}</DialogTitle>
      <DialogDescription>
        {data.computerName ?? 'A máquina escolhida'} sai das listas do dia a dia e vai para o Descarte. Nada é apagado: o
        histórico, as manutenções e as peças dela continuam salvos, e ela pode voltar depois.
      </DialogDescription>
    </DialogHeader>

    {#if data.computers}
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
          state={{ isDisabled: dialogState?.isConfirming || dialogState?.isLoadingComputers }}
          actions={{ onChange: (value: string) => (computerId = value) }}
        />
        {#if dialogState?.isLoadingComputers}
          <span class="text-muted-foreground text-xs">Carregando as máquinas…</span>
        {/if}
        {#if hasTried && !computerId}
          <p class="text-destructive text-xs" role="alert">Escolha a máquina para descartar</p>
        {/if}
      </div>
    {/if}

    <div class="flex flex-col gap-1.5">
      <span class="text-ink-700 text-sm font-medium">Motivo</span>
      <ComboboxField
        data={{ value: type, options: reasonOptions }}
        ui={{
          ariaLabel: 'Motivo do descarte',
          placeholder: 'Escolha ou cadastre um motivo',
          searchPlaceholder: 'Buscar ou cadastrar motivo…',
          createLabel: 'Cadastrar',
          emptyLabel: 'Nenhum motivo cadastrado ainda. Digite para cadastrar.',
        }}
        state={{
          isDisabled: dialogState?.isConfirming || dialogState?.isCreatingReason,
          isInvalid: Boolean(typeError || dialogState?.reasonError),
        }}
        actions={{
          onChange: (value: string) => (type = value),
          onCreate: handleCreateReason,
        }}
      />
      {#if dialogState?.isCreatingReason}
        <p class="text-muted-foreground text-xs" role="status">Cadastrando motivo…</p>
      {/if}
      {#if typeError || dialogState?.reasonError}
        <p class="text-destructive text-xs" role="alert">{typeError ?? dialogState?.reasonError}</p>
      {/if}
    </div>

    <TextAreaField
      data={{
        label: 'Observação (opcional)',
        name: 'disposalNote',
        value: reason,
        placeholder: 'Ex: placa-mãe queimada, peças aproveitáveis, sem conserto…',
        maxLength: DISPOSAL_REASON_MAX_LENGTH,
      }}
      state={{ isDisabled: dialogState?.isConfirming }}
      actions={{ onChange: (value: string) => (reason = value) }}
    />

    {#if dialogState?.error}
      <ErrorState data={{ message: dialogState.error }} ui={{ variant: 'inline' }} />
    {/if}

    <DialogFooter>
      <ActionButton
        data={{ label: 'Cancelar' }}
        ui={{ variant: 'secondary' }}
        state={{ isDisabled: dialogState?.isConfirming }}
        actions={{ onClick: actions.onCancel }}
      />
      <ActionButton
        data={{ label: 'Descartar máquina', loadingLabel: 'Descartando…' }}
        ui={{ variant: 'danger', className: 'sm:w-auto' }}
        state={{ isLoading: dialogState?.isConfirming }}
        actions={{ onClick: confirm }}
      />
    </DialogFooter>
  </DialogContent>
</Dialog>
