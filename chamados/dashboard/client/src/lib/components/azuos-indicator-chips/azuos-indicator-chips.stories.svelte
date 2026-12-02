<script module lang="ts">
  import AlarmClock from '@lucide/svelte/icons/alarm-clock';
  import Flame from '@lucide/svelte/icons/flame';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import UserX from '@lucide/svelte/icons/user-x';
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import IndicatorChips, { type AzuosIndicatorChip } from './azuos-indicator-chips.svelte';

  /* Dados inventados: os outros indicadores de uma fila de chamados qualquer. */
  const items: AzuosIndicatorChip[] = [
    { key: 'unassigned', label: 'Sem responsável', count: 14, tone: 'warning', icon: UserX },
    { key: 'urgent', label: 'Urgentes', count: 3, tone: 'danger', icon: Flame },
    { key: 'new', label: 'Novos da semana', count: 27, tone: 'brand', icon: Sparkles },
    { key: 'late', label: 'Atrasados', count: 0, tone: 'copper', icon: AlarmClock },
  ];

  const { Story } = defineMeta({
    title: 'Componentes/IndicatorChips',
    component: IndicatorChips,
    tags: ['autodocs'],
    args: { actions: { onToggle: fn() } },
  });
</script>

<!-- Nada marcado: os selos no véu do tom. -->
<Story name="Default" args={{ data: { items, selectedKeys: [] } }} />

<!-- Dois marcados: o tom cheio e o "✓" no lugar do ícone. -->
<Story name="Selected" args={{ data: { items, selectedKeys: ['unassigned', 'urgent'] } }} />

<!-- As contagens ainda não chegaram: o selo aparece, sem número e sem clique. -->
<Story name="Loading" args={{ data: { items, selectedKeys: [] }, state: { isLoading: true } }} />

<!-- Caso limite: muitos selos no celular — eles quebram linha, nunca escondem o resto. -->
<Story
  name="ManyOnMobile"
  globals={{ viewport: { value: 'celular' } }}
  args={{
    data: {
      items: [...items, ...items.map((item) => ({ ...item, key: `${item.key}-2`, label: `${item.label} (outra área)` }))],
      selectedKeys: ['new'],
    },
  }}
/>
