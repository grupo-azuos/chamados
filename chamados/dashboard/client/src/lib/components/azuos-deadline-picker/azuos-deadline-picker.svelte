<!--
  @component
  SELETOR RÁPIDO DE PRAZO (só data) — combina atalhos de 1 clique (Hoje, Amanhã, Em 3 dias,
  Em 7 dias, Em 15 dias, Sem prazo) com o calendário padrão (`AzuosCalendar`).

  Dois formatos:
  - `trigger` (padrão): selo/botão compacto que abre um balão com os atalhos e o calendário; ideal
    para definir ou ajustar prazo direto na tabela, no card, no quadro, na ficha da tarefa e no
    Mapa de Projetos sem abrir outro modal.
  - `field`: campo de formulário na altura padrão (`control-lg`) com o calendário no balão e os
    atalhos rápidos visíveis logo abaixo.

  Função pura de props: não chama API nem conhece o domínio; só devolve `YYYY-MM-DD` ou `null`.
-->
<script lang="ts" module>
  import { type StatusBadgeTone } from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';

  export type AzuosDeadlinePickerProps = {
    data: {
      /** Prazo atual em ISO (`YYYY-MM-DD`), ou nulo quando sem prazo. */
      value: string | null;
      /** Menor data aceita em ISO (ex.: data de início da tarefa). */
      min?: string | null;
      /** Dia de referência para os atalhos rápidos (`YYYY-MM-DD`). */
      today?: string;
      /** Texto exibido no gatilho quando já há prazo (ex.: `Vence 05/12/2026`). */
      label?: string | null;
      /** Texto exibido quando não há prazo definido. */
      emptyLabel?: string;
      /** Nome acessível do controle. */
      ariaLabel: string;
      /** Nome opcional do campo escondido, para formulários. */
      name?: string;
    };
    ui?: {
      variant?: 'trigger' | 'field';
      tone?: StatusBadgeTone;
      size?: 'sm' | 'md';
      className?: string;
    };
    state?: {
      isDisabled?: boolean;
      isSaving?: boolean;
      error?: string | null;
    };
    actions: {
      onChange: (value: string | null) => void;
    };
  };
</script>

<script lang="ts">
  import {
    DateFormatter,
    type DateValue,
    getLocalTimeZone,
    parseDate,
    today as currentLocalDate,
  } from '@internationalized/date';
  import Calendar from '@lucide/svelte/icons/calendar';
  import Loader2 from '@lucide/svelte/icons/loader-2';
  import X from '@lucide/svelte/icons/x';
  import { brasiliaClock } from '@template/shared/domain/task-flow.util';

  import AzuosCalendar from '$lib/components/azuos-calendar/azuos-calendar.svelte';
  import { statusToneClass } from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { Button } from '$lib/components/ui/button';
  import * as Popover from '$lib/components/ui/popover';
  import { cn } from '$lib/utils/cn';
  import { deadlinePresetsOf, normalizeIsoDay } from '$lib/utils/deadline-presets.util';
  import { formatDay } from '$lib/utils/task-due.util';

  let { data, ui, state: pickerState, actions }: AzuosDeadlinePickerProps = $props();

  const formatter = new DateFormatter('pt-BR', { dateStyle: 'medium' });

  function parseCalendarDate(iso: string | null | undefined): DateValue | undefined {
    const clean = normalizeIsoDay(iso);
    if (!clean) return undefined;
    try {
      return parseDate(clean);
    } catch {
      return undefined;
    }
  }

  let isOpen = $state(false);
  let calendarPage = $state.raw<DateValue>(currentLocalDate(getLocalTimeZone()));

  const variant = $derived(ui?.variant ?? 'trigger');
  const size = $derived(ui?.size ?? 'md');
  const isDisabled = $derived(Boolean(pickerState?.isDisabled || pickerState?.isSaving));
  const normalizedValue = $derived(normalizeIsoDay(data.value));
  const internalDate = $derived(parseCalendarDate(normalizedValue));
  const minDate = $derived(parseCalendarDate(data.min));
  const referenceToday = $derived(normalizeIsoDay(data.today) ?? brasiliaClock().day);
  const presets = $derived(deadlinePresetsOf(referenceToday, data.min));

  $effect(() => {
    if (internalDate) {
      calendarPage = internalDate;
      return;
    }
    calendarPage = parseCalendarDate(referenceToday) ?? currentLocalDate(getLocalTimeZone());
  });

  const triggerText = $derived.by(() => {
    if (normalizedValue) return data.label ?? formatDay(normalizedValue);

    return data.emptyLabel ?? 'Definir prazo';
  });

  const fieldText = $derived.by(() => {
    if (internalDate) return formatter.format(internalDate.toDate(getLocalTimeZone()));

    return data.emptyLabel ?? 'Sem prazo';
  });

  function selectIso(iso: string | null) {
    if (isDisabled) return;
    isOpen = false;
    if (iso === normalizedValue) return;
    actions.onChange(iso);
  }

  function handleCalendarSelect(next: DateValue | undefined) {
    selectIso(next ? next.toString() : null);
  }
</script>

{#snippet presetPills(closeOnSelect: boolean)}
  <div class="flex flex-wrap gap-1.5" role="group" aria-label="Opções rápidas de prazo">
    {#each presets as preset (preset.key)}
      {@const isSelected = normalizedValue === preset.iso}
      <button
        type="button"
        disabled={isDisabled || preset.isDisabled}
        aria-pressed={isSelected}
        onclick={(event) => {
          event.stopPropagation();
          if (closeOnSelect) {
            selectIso(preset.iso);
            return;
          }
          if (!isDisabled && preset.iso !== normalizedValue) actions.onChange(preset.iso);
        }}
        class={cn(
          'rounded-chip focus-visible:ring-ring/50 inline-flex items-center px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:outline-none',
          isSelected
            ? 'bg-primary text-primary-foreground'
            : 'bg-muted text-foreground hover:bg-hover-veil',
          (isDisabled || preset.isDisabled) ? 'cursor-not-allowed opacity-45' : 'cursor-pointer',
        )}
      >
        {preset.label}
      </button>
    {/each}
    {#if normalizedValue !== null}
      <button
        type="button"
        disabled={isDisabled}
        onclick={(event) => {
          event.stopPropagation();
          selectIso(null);
        }}
        class={cn(
          'rounded-chip bg-muted text-muted-foreground hover:bg-hover-veil hover:text-foreground focus-visible:ring-ring/50 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:outline-none',
          isDisabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer',
        )}
      >
        <X class="size-3 shrink-0" aria-hidden="true" />
        Sem prazo
      </button>
    {/if}
  </div>
{/snippet}

{#if variant === 'field'}
  <div class={cn('flex flex-col gap-2', ui?.className)}>
    {#if data.name}
      <input
        type="hidden"
        name={data.name}
        value={normalizedValue ?? ''}
        autocomplete="off"
        disabled={isDisabled}
      />
    {/if}
    <Popover.Root bind:open={isOpen}>
      <Popover.Trigger>
        {#snippet child({ props })}
          <Button
            {...props}
            type="button"
            variant="outline"
            disabled={isDisabled}
            aria-label={data.ariaLabel}
            aria-invalid={Boolean(pickerState?.error)}
            class={cn(
              'control-lg rounded-control border-input bg-muted text-foreground hover:bg-accent/40 dark:bg-muted dark:hover:bg-accent/40 w-full justify-start text-left font-normal shadow-xs transition-colors',
              !internalDate && 'text-muted-foreground',
              pickerState?.error && 'bg-destructive-soft dark:bg-destructive-soft',
            )}
          >
            {#if pickerState?.isSaving}
              <Loader2 class="text-muted-foreground mr-2.5 size-4 animate-spin" aria-hidden="true" />
            {:else}
              <Calendar class="text-muted-foreground mr-2.5 size-4" aria-hidden="true" />
            {/if}
            <span class="min-w-0 flex-1 truncate" title={fieldText}>{fieldText}</span>
          </Button>
        {/snippet}
      </Popover.Trigger>
      <Popover.Content
        sideOffset={6}
        align="center"
        aria-label={data.ariaLabel}
        class="rounded-surface bg-popover ring-foreground/8 w-auto border-transparent p-0 shadow-xl ring-1"
      >
        <AzuosCalendar
          data={{ value: internalDate, month: calendarPage, min: minDate }}
          ui={{ className: 'rounded-control border-0 p-3' }}
          state={{ isDisabled }}
          actions={{
            onValueChange: handleCalendarSelect,
            onMonthChange: (next) => (calendarPage = next),
          }}
        />
      </Popover.Content>
    </Popover.Root>

    {@render presetPills(false)}

    {#if pickerState?.error}
      <p role="alert" class="text-destructive text-xs font-medium">{pickerState.error}</p>
    {/if}
  </div>
{:else}
  <div class={cn('inline-flex max-w-full', ui?.className)}>
    <Popover.Root bind:open={isOpen}>
      <Popover.Trigger>
        {#snippet child({ props })}
          <button
            {...props}
            type="button"
            disabled={isDisabled}
            aria-label={data.ariaLabel}
            onclick={(event) => {
              event.stopPropagation();
              const originalClick = props.onclick as ((e: MouseEvent) => void) | undefined;
              originalClick?.(event);
            }}
            class={cn(
              'focus-visible:ring-ring/50 inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:outline-none',
              size === 'sm' ? 'px-2 py-0.5' : 'px-2.5 py-1',
              normalizedValue
                ? statusToneClass({ tone: ui?.tone ?? 'neutral' })
                : 'bg-muted text-muted-foreground hover:text-foreground',
              isDisabled ? 'cursor-not-allowed opacity-60' : 'hover:brightness-95 cursor-pointer',
            )}
          >
            {#if pickerState?.isSaving}
              <Loader2 class="size-3 shrink-0 animate-spin" aria-hidden="true" />
            {:else}
              <Calendar class="size-3 shrink-0" aria-hidden="true" />
            {/if}
            <span class="min-w-0 truncate">{triggerText}</span>
          </button>
        {/snippet}
      </Popover.Trigger>
      <Popover.Content
        sideOffset={6}
        align="end"
        aria-label={data.ariaLabel}
        class="rounded-surface bg-popover ring-foreground/8 w-72 border-transparent p-3 shadow-xl ring-1"
      >
        <div class="flex flex-col gap-3">
          <div class="flex flex-col gap-1.5">
            <span class="text-muted-foreground text-xs font-medium">Opções rápidas</span>
            {@render presetPills(true)}
          </div>
          <div class="border-border border-t pt-2">
            <AzuosCalendar
              data={{ value: internalDate, month: calendarPage, min: minDate }}
              ui={{ className: 'rounded-control border-0 p-0' }}
              state={{ isDisabled }}
              actions={{
                onValueChange: handleCalendarSelect,
                onMonthChange: (next) => (calendarPage = next),
              }}
            />
          </div>
        </div>
      </Popover.Content>
    </Popover.Root>
  </div>
{/if}
