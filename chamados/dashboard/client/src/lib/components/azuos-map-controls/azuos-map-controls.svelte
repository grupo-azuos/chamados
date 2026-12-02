<!--
  @component
  CONTROLES FLUTUANTES PADRÃO DE MAPA — igual em todas as views de mapa (Projetos, Tarefas e
  Rastreabilidade):
  - Topo direito: ações contextuais opcionais (`children`), `Enquadrar` e `Tela cheia` / `Sair da tela cheia`.
  - Base esquerda: controles verticais de zoom (`Aproximar`, `Afastar` e `Ver tudo`).
  - Base central: pílula discreta de resumo quando `data.summaryText` é informado.
  - Reenquadra o mapa suavemente (`fitView`) sempre que `data.fitKey` muda.
-->
<script lang="ts" module>
  import type { Snippet } from 'svelte';

  export type AzuosMapControlsProps = {
    data?: {
      /** Resumo curto exibido na pílula central da base (ex.: "8 máquinas · 17 chamados"). */
      summaryText?: string | null;
      /** Chave que, ao mudar, reenquadra o mapa suavemente (`fitView`). */
      fitKey?: string;
      /** Folga aplicada ao enquadrar o mapa. @default 0.16 */
      fitPadding?: number;
    };
    state?: {
      /** Verdadeiro quando o mapa está em tela cheia sem a barra superior de filtros. */
      isFullCanvas?: boolean;
    };
    actions?: {
      onToggleFullscreen?: () => void;
    };
    /** Ações contextuais específicas de cada mapa, exibidas antes de Enquadrar e Tela cheia. */
    children?: Snippet;
  };
</script>

<script lang="ts">
  import Maximize from '@lucide/svelte/icons/maximize';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import ZoomIn from '@lucide/svelte/icons/zoom-in';
  import ZoomOut from '@lucide/svelte/icons/zoom-out';
  import { Panel, useSvelteFlow } from '@xyflow/svelte';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';

  let { data, state: controlState, actions, children }: AzuosMapControlsProps = $props();

  const flow = useSvelteFlow();
  const padding = $derived(data?.fitPadding ?? 0.16);
  let lastFitKey = '';

  $effect(() => {
    const key = data?.fitKey ?? '';
    if (!key || key === lastFitKey) return;
    lastFitKey = key;
    const timer = setTimeout(() => {
      void flow.fitView({ padding, duration: 220 });
    }, 40);

    return () => clearTimeout(timer);
  });
</script>

<Panel
  position="top-right"
  class="rounded-box bg-card shadow-card flex flex-wrap items-center gap-1 p-1"
>
  {@render children?.()}

  <ActionButton
    data={{ label: 'Enquadrar' }}
    ui={{ variant: 'ghost', size: 'sm', icon: Maximize }}
    actions={{ onClick: () => void flow.fitView({ padding, duration: 240 }) }}
  />

  {#if actions?.onToggleFullscreen}
    <ActionButton
      data={{ label: controlState?.isFullCanvas ? 'Sair da tela cheia' : 'Tela cheia' }}
      ui={{
        variant: 'ghost',
        size: 'sm',
        icon: controlState?.isFullCanvas ? Minimize2 : Maximize2,
      }}
      actions={{ onClick: actions.onToggleFullscreen }}
    />
  {/if}
</Panel>

<Panel position="bottom-left" class="rounded-box bg-card shadow-card flex flex-col gap-1 p-1">
  <ActionButton
    data={{ label: 'Aproximar' }}
    ui={{ variant: 'ghost', size: 'sm', icon: ZoomIn, isIconOnly: true }}
    actions={{ onClick: () => void flow.zoomIn({ duration: 180 }) }}
  />
  <ActionButton
    data={{ label: 'Afastar' }}
    ui={{ variant: 'ghost', size: 'sm', icon: ZoomOut, isIconOnly: true }}
    actions={{ onClick: () => void flow.zoomOut({ duration: 180 }) }}
  />
  <ActionButton
    data={{ label: 'Ver tudo' }}
    ui={{ variant: 'ghost', size: 'sm', icon: Maximize, isIconOnly: true }}
    actions={{ onClick: () => void flow.fitView({ padding, duration: 240 }) }}
  />
</Panel>

{#if data?.summaryText}
  <Panel position="bottom-center">
    <div
      class="rounded-full bg-card text-muted-foreground shadow-card px-3.5 py-1.5 text-xs font-medium tabular-nums"
    >
      {data.summaryText}
    </div>
  </Panel>
{/if}
