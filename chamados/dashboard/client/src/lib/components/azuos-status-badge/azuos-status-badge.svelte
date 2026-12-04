<!--
  @component
  O SELO DE SITUAÇÃO — "Aberto", "Em atendimento", "Resolvido". Uma palavra curta, num tom que diz
  de relance se está tudo bem.

  O TOM É PASSADO, NÃO ESCOLHIDO AQUI. Quem sabe que "Resolvido" é verde é o domínio (em
  `shared/src/domain`) — deixar cada tela escolher a cor é como a mesma situação aparece verde numa
  lista e cinza em outra. As cores vêm dos tokens de estado: fundo claro do tom com o texto no tom,
  o mesmo par em todos, inclusive no amarelo (pelo `-ink`).

  `data.label` é o texto; vazio, o selo dá lugar a um "Não preenchido" em cinza, porque situação
  vazia não é uma situação. `ui` leva o `tone`, a `color` escolhida pela pessoa (`#rrggbb`, que aparece
  exatamente como foi escolhida), um `icon` antes do texto, o `size` (`sm`/`md`) e `className`. Numa
  coluna estreita o selo encolhe e corta o texto com reticências.
-->
<script lang="ts" module>
  import type { LucideIcon } from '@lucide/svelte';

  import { cardColorFromHex, cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';

  export type StatusBadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'brand';

  export type AzuosStatusBadgeProps = {
    data: { label: string | null | undefined };
    ui?: {
      tone?: StatusBadgeTone;
      /** Uma cor escolhida pela pessoa (`#rrggbb`): aparece exatamente como foi escolhida. */
      color?: string | null;
      icon?: LucideIcon;
      size?: 'sm' | 'md';
      className?: string;
    };
  };

  /* O selo no padrão Apple: FUNDO CLARO DO TOM com o texto no tom — o mesmo par em todos,
     inclusive no amarelo (fundo amarelo bem claro, texto escuro no claro e amarelo no escuro,
     pelo `-ink`). Selo amarelo cheio gritava mais que o resto da linha. */
  const TONE_CLASSES: Record<StatusBadgeTone, string> = {
    neutral: 'bg-muted text-muted-foreground',
    info: 'bg-info-soft text-info',
    success: 'bg-success-soft text-success',
    warning: 'bg-warning-soft text-warning-ink',
    danger: 'bg-destructive-soft text-destructive',
    brand: 'bg-primary-soft text-primary',
  };

  export function statusToneClass(ui: AzuosStatusBadgeProps['ui']): string {
    if (ui?.color) return cn('bg-muted', cardToneClasses(cardColorFromHex(ui.color)).text);

    return TONE_CLASSES[ui?.tone ?? 'neutral'];
  }

  /** O `style` que leva a cor escolhida pela pessoa ao texto do selo; vazio nos tons fixos. */
  export function statusToneStyle(ui: AzuosStatusBadgeProps['ui']): string | undefined {
    if (!ui?.color) return undefined;

    return cardToneClasses(cardColorFromHex(ui.color)).style || undefined;
  }
</script>

<script lang="ts">
  let { data, ui }: AzuosStatusBadgeProps = $props();

  const Icon = $derived(ui?.icon);
</script>

<!-- Situação vazia não é uma situação: um selo cinza escrito "—" faria parecer que alguém
     respondeu algo. Linha que ninguém tocou fica sem selo. -->
{#if !data.label}
  <span class={cn('text-muted-foreground text-xs', ui?.className)}>Não preenchido</span>
{:else}
  <span
    class={cn(
      /* `max-w-full`: numa coluna estreita o selo encolhe e corta o texto, nunca estoura. */
      'inline-flex max-w-full min-w-0 items-center gap-1 rounded-full text-xs font-semibold whitespace-nowrap',
      ui?.size === 'sm' ? 'px-2 py-0.5' : 'px-2.5 py-1',
      statusToneClass(ui),
      ui?.className,
    )}
    style={statusToneStyle(ui)}
  >
    {#if Icon}
      <Icon class="size-3 shrink-0" aria-hidden="true" />
    {/if}
    <!-- O texto num `span` próprio: com `max-w-*` em `ui.className`, o selo corta com
         reticências em vez de empurrar a coluna. -->
    <span class="min-w-0 truncate">{data.label}</span>
  </span>
{/if}
