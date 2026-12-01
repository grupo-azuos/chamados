<!--
  @component
  DESCARTES VINCULADOS AO CHAMADO — mostra computadores, peças do depósito e itens livres
  descartados com vínculo a este chamado, com atalho para registrar um novo descarte já
  amarrado ao protocolo.

  Função pura de props: não busca dados e não navega.
-->
<script lang="ts" module>
  import {
    disposalOriginLabel,
    disposalOriginTone,
    disposalTypeLabel,
    disposalTypeTone,
  } from '@template/shared/domain/disposal.util';
  import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';

  export type AzuosTicketDisposalsSectionProps = {
    data: {
      entries: DisposalEntry[];
    };
    ui?: {
      className?: string;
    };
    state?: {
      isLoading?: boolean;
      canWrite?: boolean;
      revertingKey?: string | null;
      error?: string | null;
      actionError?: string | null;
    };
    actions: {
      onRegister?: () => void;
      onOpenDisposal: () => void;
      onOpenComputer?: (computerId: number) => void;
      onRevert?: (entry: DisposalEntry) => void;
    };
  };
</script>

<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import Box from '@lucide/svelte/icons/box';
  import MonitorOff from '@lucide/svelte/icons/monitor-off';
  import Package from '@lucide/svelte/icons/package';
  import Plus from '@lucide/svelte/icons/plus';
  import Undo2 from '@lucide/svelte/icons/undo-2';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cn } from '$lib/utils/cn';
  import { formatDate } from '$lib/utils/format-date';

  let { data, ui, state: viewState, actions }: AzuosTicketDisposalsSectionProps = $props();

  const canWrite = $derived(viewState?.canWrite !== false);
  const errorMessage = $derived(viewState?.actionError ?? viewState?.error ?? null);

  function iconOf(entry: DisposalEntry) {
    if (entry.origin === 'computer') return MonitorOff;
    if (entry.origin === 'part') return Package;

    return Box;
  }

  function revertLabelOf(entry: DisposalEntry): string {
    if (entry.origin === 'computer') return 'Voltar ao inventário';
    if (entry.origin === 'part') return 'Estornar';

    return 'Remover';
  }
</script>

<div class={cn('w-full', ui?.className)} data-slot="ticket-disposals-section">
  <ContentCard
    data={{
      label: 'Descartes vinculados',
      title: 'Descartes vinculados',
      meta: 'Computadores, peças do depósito e itens livres registrados neste chamado.',
    }}
  >
    {#snippet body()}
      <div class="flex flex-col gap-3 pb-1">
        <div class="flex flex-wrap items-center justify-end gap-2">
          <ActionButton
            data={{ label: 'Abrir Descarte' }}
            ui={{ variant: 'secondary', size: 'sm', icon: ArrowUpRight }}
            actions={{ onClick: actions.onOpenDisposal }}
          />
          {#if canWrite && actions.onRegister}
            <ActionButton
              data={{ label: 'Registrar descarte' }}
              ui={{ variant: 'primary', size: 'sm', icon: Plus }}
              actions={{ onClick: actions.onRegister }}
            />
          {/if}
        </div>

        {#if errorMessage}
          <ErrorState data={{ message: errorMessage }} ui={{ variant: 'inline' }} />
        {/if}

        {#if viewState?.isLoading}
          <div class="flex flex-col gap-2" aria-busy="true" aria-label="Carregando descartes vinculados">
            <Skeleton class="h-14 w-full" />
            <Skeleton class="h-14 w-full" />
          </div>
        {:else if data.entries.length === 0}
          <p class="text-muted-foreground rounded-box bg-muted px-3.5 py-3 text-sm">
            Nenhum item descartado vinculado a este chamado.
          </p>
        {:else}
          <ul class="divide-border flex flex-col divide-y" aria-label="Itens descartados vinculados">
            {#each data.entries as entry (entry.key)}
              {@const Icon = iconOf(entry)}
              <li class="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
                <div class="flex min-w-0 items-start gap-2.5">
                  <span class="bg-muted text-muted-foreground mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg">
                    <Icon class="size-4" aria-hidden="true" />
                  </span>
                  <div class="flex min-w-0 flex-col gap-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-foreground text-sm font-medium break-words">
                        {entry.quantity > 1 ? `${entry.name} (${entry.quantity} un.)` : entry.name}
                      </span>
                      <StatusBadge
                        data={{ label: disposalOriginLabel(entry.origin) }}
                        ui={{ tone: disposalOriginTone(entry.origin), size: 'sm' }}
                      />
                      <StatusBadge
                        data={{ label: disposalTypeLabel(entry.type) }}
                        ui={{ tone: disposalTypeTone(entry.type), size: 'sm' }}
                      />
                    </div>
                    {#if entry.reason}
                      <p class="text-muted-foreground text-xs break-words">{entry.reason}</p>
                    {/if}
                    <div class="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span>Saiu em {formatDate(entry.disposedAt)}</span>
                      {#if entry.computerId && entry.computerLabel && actions.onOpenComputer}
                        <button
                          type="button"
                          class="text-primary hover:underline"
                          onclick={() => actions.onOpenComputer?.(entry.computerId!)}
                        >
                          Máquina: {entry.computerLabel}
                        </button>
                      {/if}
                      {#if entry.origin === 'manual' && entry.partName}
                        <span>Depósito: {entry.partName}</span>
                      {/if}
                    </div>
                  </div>
                </div>

                {#if entry.canRevert && canWrite && actions.onRevert}
                  <div class="shrink-0 self-end sm:self-center">
                    <ActionButton
                      data={{ label: revertLabelOf(entry), loadingLabel: 'Estornando…' }}
                      ui={{ variant: 'secondary', size: 'sm', icon: Undo2 }}
                      state={{ isLoading: viewState?.revertingKey === entry.key }}
                      actions={{ onClick: () => actions.onRevert?.(entry) }}
                    />
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/snippet}
  </ContentCard>
</div>
