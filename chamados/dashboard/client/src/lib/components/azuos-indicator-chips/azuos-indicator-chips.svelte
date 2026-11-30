<!--
  @component
  OS "OUTROS INDICADORES" DA TELA DE DADOS — a linha de selos logo abaixo dos cards principais.

  Os cards principais são poucos (quatro) e grandes; o que mais a tela sabe contar ("sem
  responsável", "urgentes", "novos da semana") vira selo: menor, simples, um ao lado do outro, e
  QUEBRANDO LINHA quando são muitos — nunca uma faixa que esconde o resto à direita.

  Cada selo é ícone + rótulo + contagem, no TOM DO ASSUNTO: em repouso, o véu do tom por baixo
  (`cardToneVeilOf`) e o ícone no tom; MARCADO, o tom cheio com o texto claro e o "✓" no lugar do
  ícone — dá para ler o estado sem cor também. O comportamento é o dos cards: clicar filtra a lista
  e o selo fica marcado; clicar de novo desmarca. Vários podem valer juntos, e somam com a busca e
  os filtros (E) — quem guarda isso é o `useDataView`.

  Função pura de props: a tela diz quais existem, quantos cada um conta e quais estão marcados.
  `state.isLoading`: as contagens ainda não chegaram — o selo aparece, sem número e sem clique.
-->
<script lang="ts" module>
  import type { LucideIcon } from '@lucide/svelte';

  import { type AzuosCardTone } from '$lib/utils/card-tone.util';

  export type AzuosIndicatorChip = {
    key: string;
    label: string;
    count: number;
    tone: AzuosCardTone;
    icon?: LucideIcon;
  };

  export type AzuosIndicatorChipsProps = {
    data: {
      items: AzuosIndicatorChip[];
      selectedKeys: readonly string[];
      /** O nome da linha, que aparece antes dos selos. @default 'Outros indicadores' */
      label?: string;
    };
    ui?: { className?: string };
    state?: { isLoading?: boolean };
    actions: { onToggle: (key: string) => void };
  };

  /** O nome lido do selo: o número e o que o próximo clique faz. */
  export function chipLabelOf(item: AzuosIndicatorChip, count: string, isSelected: boolean): string {
    return `${item.label} ${count}: ${isSelected ? 'tirar o filtro' : 'filtrar a lista'}`;
  }
</script>

<script lang="ts">
  import Check from '@lucide/svelte/icons/check';

  import { cardToneClasses, cardToneVeilOf } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: chipsState, actions }: AzuosIndicatorChipsProps = $props();

  const label = $derived(data.label ?? 'Outros indicadores');

  /* Sem a contagem, o clique não filtra: a pessoa marcaria um recorte sem saber o tamanho dele. */
  function toggle(key: string) {
    if (chipsState?.isLoading) return;
    actions.onToggle(key);
  }
</script>

{#if data.items.length > 0}
  <section aria-label={label} data-slot="indicator-chips" class={cn('flex flex-wrap items-center gap-2', ui?.className)}>
    <span class="text-muted-foreground mr-1 text-sm font-medium">{label}</span>
    {#each data.items as item (item.key)}
      {@const isSelected = data.selectedKeys.includes(item.key)}
      {@const tone = cardToneClasses(item.tone)}
      {@const Icon = isSelected ? Check : item.icon}
      {@const count = chipsState?.isLoading ? '…' : item.count.toLocaleString('pt-BR')}
      <!-- Em repouso, o véu do tom; marcado, o tom cheio (o `dot` do card: fundo + texto claro). -->
      <button
        type="button"
        aria-pressed={isSelected}
        aria-label={chipLabelOf(item, count, isSelected)}
        disabled={chipsState?.isLoading}
        onclick={() => toggle(item.key)}
        style={isSelected ? undefined : `background-color: ${cardToneVeilOf(item.tone)}`}
        class={cn(
          'control-sm rounded-chip inline-flex max-w-full items-center gap-1.5 px-3 text-sm font-medium',
          'focus-visible:ring-ring transition-colors outline-none focus-visible:ring-2 disabled:cursor-default',
          isSelected ? tone.dot : 'text-foreground',
        )}
      >
        {#if Icon}
          <Icon aria-hidden="true" class={cn('size-3.5 shrink-0', !isSelected && tone.text)} />
        {/if}
        <span class="truncate">{item.label}</span>
        <span class="font-semibold tabular-nums">{count}</span>
      </button>
    {/each}
  </section>
{/if}
