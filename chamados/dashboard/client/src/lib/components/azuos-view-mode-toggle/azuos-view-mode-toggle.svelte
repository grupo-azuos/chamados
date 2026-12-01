<!--
  @component
  O SELETOR DE MODO DE VISUALIZAÇÃO DO GRUPO — em formato de abas de ícones com indicador que desliza.

  Padroniza em todas as telas a alternância entre os formatos de visualização disponíveis:
  tabela, cards, quadro (kanban), calendário, linha do tempo (timeline) e mapa.

  Recebe os modos que a tela suporta e o modo atual, organizando os botões de ícone com
  tooltips acessíveis e respeitando o padrão Apple da casa.

  - Tabela: oculta abaixo de `xl` (no celular e tablet listas viram cards automaticamente).
  - O botão ativo ganha o fundo azul principal (`bg-primary`) com animação deslizante.
-->
<script lang="ts" module>
  import type { LucideIcon } from '@lucide/svelte';
  import Calendar from '@lucide/svelte/icons/calendar';
  import CalendarRange from '@lucide/svelte/icons/calendar-range';
  import Columns3 from '@lucide/svelte/icons/columns-3';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import Network from '@lucide/svelte/icons/network';
  import Table from '@lucide/svelte/icons/table';

  export type AzuosViewMode =
    | 'table'
    | 'cards'
    | 'board'
    | 'calendar'
    | 'timeline'
    | 'map';

  export type AzuosViewModeItem = {
    mode: AzuosViewMode | string;
    label?: string;
    icon?: LucideIcon;
  };

  export type AzuosViewModeToggleProps = {
    data: {
      modes: readonly (AzuosViewMode | AzuosViewModeItem)[];
      value: AzuosViewMode | string;
    };
    ui?: {
      ariaLabel?: string;
      className?: string;
    };
    actions: {
      onChange: (mode: AzuosViewMode) => void;
    };
  };

  export const CANONICAL_VIEW_MODES: Record<AzuosViewMode, { label: string; icon: LucideIcon }> = {
    table: { label: 'Ver em tabela', icon: Table },
    cards: { label: 'Ver em cards', icon: LayoutGrid },
    board: { label: 'Ver em quadro', icon: Columns3 },
    calendar: { label: 'Ver em calendário', icon: Calendar },
    timeline: { label: 'Ver em linha do tempo', icon: CalendarRange },
    map: { label: 'Ver em mapa', icon: Network },
  };

  export function resolveModeItem(item: AzuosViewMode | AzuosViewModeItem): {
    mode: string;
    label: string;
    icon: LucideIcon;
  } {
    if (typeof item === 'string') {
      const canonical = CANONICAL_VIEW_MODES[item as AzuosViewMode];
      return {
        mode: item,
        label: canonical ? canonical.label : `Ver em ${item}`,
        icon: canonical ? canonical.icon : LayoutGrid,
      };
    }

    const canonical = CANONICAL_VIEW_MODES[item.mode as AzuosViewMode];
    return {
      mode: item.mode,
      label: item.label ?? (canonical ? canonical.label : `Ver em ${item.mode}`),
      icon: item.icon ?? (canonical ? canonical.icon : LayoutGrid),
    };
  }

  /**
   * Qual botão deve ficar marcado. No estreito (abaixo de xl), tabela não existe;
   * se a tela estiver em tabela, marca cards para manter o feedback visual correto.
   */
  export function effectiveActiveMode(value: string, isNarrow: boolean, availableModes: string[]): string {
    if (value === 'table' && isNarrow && availableModes.includes('cards')) {
      return 'cards';
    }
    return value;
  }
</script>

<script lang="ts">
  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import { useMediaQuery, XL_BREAKPOINT } from '$lib/hooks/use-media-query/use-media-query.svelte';
  import { slidingIndicator } from '$lib/motion/sliding-indicator';
  import { cn } from '$lib/utils/cn';

  let { data, ui, actions }: AzuosViewModeToggleProps = $props();

  const narrow = useMediaQuery(XL_BREAKPOINT);

  const resolvedModes = $derived((data?.modes ?? []).map(resolveModeItem));
  const availableModeKeys = $derived(resolvedModes.map((m) => m.mode));

  const activeMode = $derived(
    effectiveActiveMode(data?.value ?? '', narrow.current, availableModeKeys),
  );

  const ACTIVE = 'text-primary-foreground hover:bg-transparent hover:text-primary-foreground';

  function choose(mode: string) {
    if (mode === data.value) return;
    actions.onChange(mode as AzuosViewMode);
  }
</script>

<div
  role="group"
  aria-label={ui?.ariaLabel ?? 'Formato de visualização'}
  use:slidingIndicator={{
    selector: '[aria-pressed="true"]',
    indicatorClass: 'rounded-full bg-primary',
    attributes: ['aria-pressed'],
  }}
  class={cn(
    'bg-muted w-fit items-center gap-0.5 rounded-full p-0.5 inline-flex',
    ui?.className,
  )}
>
  {#each resolvedModes as item (item.mode)}
    {@const isItemActive = activeMode === item.mode}
    <ActionButton
      data={{ label: item.label }}
      ui={{
        variant: 'ghost',
        size: 'sm',
        icon: item.icon,
        isIconOnly: true,
        className: cn(
          'rounded-full shadow-none',
          item.mode === 'table' && 'hidden xl:inline-flex',
          isItemActive && ACTIVE,
        ),
      }}
      state={{ isPressed: isItemActive }}
      actions={{ onClick: () => choose(item.mode) }}
    />
  {/each}
</div>
