<!--
  @component
  DESCARTAR UMA MÁQUINA — a pergunta, com o tipo e o motivo.

  Tem diálogo próprio, e não um `ConfirmDialog`, por causa dos dois campos. Explica que nada é
  apagado (a máquina vai para o Descarte com histórico, manutenções e peças, e pode voltar). O tipo
  é escolhido em pastilhas, com a explicação dele numa legenda embaixo. O motivo é OBRIGATÓRIO: sem
  ele, confirmar mostra o erro colado no campo, sem ida ao servidor.

  Função pura de props: o tipo e o motivo saem no `onConfirm`. O componente não grava nada.

  - `data.computerName`: a máquina da pergunta.
  - `state`: `isOpen`, `isConfirming` (trava os campos e mostra "Descartando…") e `error`.
  - `actions`: `onConfirm({ type, reason })` e `onCancel`.
-->
<script lang="ts" module>
  import {
    DISPOSAL_TYPES,
    DISPOSAL_TYPE_LABELS,
    disposalTypeHint,
    disposalTypeTone,
    type DisposalType,
  } from '@template/shared/domain/disposal.util';
  import { DISPOSAL_REASON_MAX_LENGTH } from '@template/shared/schemas/computer.schema';
  import type { AzuosComputerSearchOption } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';

  /**
   * DESCARTAR UMA MÁQUINA — a pergunta, com o tipo e o motivo.
   *
   * Tem diálogo próprio, e não um `ConfirmDialog`, por causa dos dois campos. O motivo é
   * OBRIGATÓRIO: uma saída sem explicação vira, meses depois, uma máquina na lista de
   * descarte que ninguém sabe por que saiu — e alguém a devolve "para testar".
   *
   * Função pura de props: o que foi escolhido sai no `onConfirm`. O componente não grava nada.
   */
  export type AzuosComputerDisposalDialogProps = {
    data: { computerName?: string; computers?: AzuosComputerSearchOption[] };
    state?: { isOpen?: boolean; isConfirming?: boolean; isLoadingComputers?: boolean; error?: string | null };
    actions: {
      onConfirm: (input: { type: DisposalType; reason: string; computerId?: number }) => void;
      onCancel: () => void;
    };
  };

  /**
   * A pastilha mostra só o nome — a explicação do que ele significa vai numa legenda
   * embaixo. O nome mais o motivo juntos ("Com defeito — ainda rende peça...") era comprido
   * demais para caber numa pastilha, o formato pensado pra uma palavra ou duas.
   */
  const TYPE_OPTIONS = DISPOSAL_TYPES.map((type) => ({
    value: type,
    label: DISPOSAL_TYPE_LABELS[type],
    tone: disposalTypeTone(type),
  }));
</script>

<script lang="ts">
  import LaptopIcon from '@lucide/svelte/icons/laptop';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '$lib/components/azuos-dialog/azuos-dialog';
  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import OptionPicker from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
  import TextAreaField from '$lib/components/azuos-text-area-field/azuos-text-area-field.svelte';

  let { data, state: dialogState, actions }: AzuosComputerDisposalDialogProps = $props();

  /* Estado puramente visual: o que está escolhido enquanto o diálogo está aberto. */
  let type = $state<DisposalType>('defect');
  let reason = $state('');
  let computerId = $state('');

  /* O erro do motivo é conferido aqui porque o campo é o único obrigatório, e a recusa
     precisa aparecer colada nele — não depois de uma ida ao servidor. */
  let hasTried = $state(false);

  /* Ao reabrir o diálogo, começa limpo para não sobrar erro nem texto de uma tentativa anterior. */
  $effect(() => {
    if (!dialogState?.isOpen) return;
    type = 'defect';
    reason = '';
    computerId = '';
    hasTried = false;
  });

  const machineOptions = $derived(
    (data.computers ?? []).map((computer) => ({
      value: computer.value,
      label:
        computer.code && computer.code !== computer.label
          ? `${computer.label} (${computer.code})`
          : computer.label,
      icon: LaptopIcon,
    })),
  );

  const reasonError = $derived(
    hasTried && reason.trim() === '' ? 'Diga por que a máquina saiu de uso' : null,
  );

  function confirm(): void {
    hasTried = true;
    if (reason.trim() === '') return;
    if (data.computers && !data.computers.some((computer) => computer.value === computerId)) return;

    actions.onConfirm({ type, reason: reason.trim(), ...(data.computers ? { computerId: Number(computerId) } : {}) });
  }
</script>

<Dialog
  open={dialogState?.isOpen ?? false}
  onOpenChange={(isOpen: boolean) => (isOpen ? undefined : actions.onCancel())}
>
  <DialogContent showCloseButton={false}>
    <!-- O cabeçalho da casa: título e descrição, sem selo de ícone desenhado à mão. -->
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
        <!-- Mesmo seletor com busca do chamado e da manutenção: nunca diálogo dentro de diálogo. -->
        <OptionPicker
          data={{ value: computerId, options: machineOptions }}
          ui={{
            ariaLabel: 'Máquina para descarte',
            placeholder: 'Escolha a máquina',
            fullWidth: true,
            mode: 'combobox',
            searchPlaceholder: 'Buscar máquina…',
            showSelectedTooltip: true,
          }}
          state={{ isDisabled: dialogState?.isConfirming || dialogState?.isLoadingComputers }}
          actions={{ onChange: (value: string) => (computerId = value) }}
        />
        {#if dialogState?.isLoadingComputers}
          <span class="text-muted-foreground text-xs">Carregando as máquinas do inventário…</span>
        {/if}
        {#if hasTried && !computerId}
          <p class="text-destructive text-xs" role="alert">Escolha a máquina para descartar</p>
        {/if}
      </div>
    {/if}

    <div class="flex flex-col gap-1.5">
      <span class="text-ink-700 text-sm font-medium">Tipo de descarte</span>
      <OptionPicker
        data={{ value: type, options: TYPE_OPTIONS }}
        ui={{ ariaLabel: 'Tipo de descarte', fullWidth: true }}
        state={{ isDisabled: dialogState?.isConfirming }}
        actions={{ onChange: (value: string) => (type = value as DisposalType) }}
      />
      <span class="text-muted-foreground text-xs">{disposalTypeHint(type)}</span>
    </div>

    <TextAreaField
      data={{
        label: 'Motivo',
        name: 'disposalReason',
        value: reason,
        placeholder: 'Ex: placa-mãe queimada, sem conserto',
        maxLength: DISPOSAL_REASON_MAX_LENGTH,
      }}
      state={{ error: reasonError, isDisabled: dialogState?.isConfirming }}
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
