<!--
  @component
  CONTROLES FLUTUANTES DO CANVAS — barra superior direita contextual por modo (Caminho crítico,
  Recolher raias, Expandir todos, Dependências cruzadas e Enquadrar), zoom vertical à esquerda e
  pílula de resumo central na base.
-->
<script lang="ts">
  import AlertTriangle from '@lucide/svelte/icons/alert-triangle';
  import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
  import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import Maximize from '@lucide/svelte/icons/maximize';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import ZoomIn from '@lucide/svelte/icons/zoom-in';
  import ZoomOut from '@lucide/svelte/icons/zoom-out';
  import { Panel, useSvelteFlow } from '@xyflow/svelte';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import { type ProjectMapCanvasMode } from '$lib/utils/project-map-layouts.util';

  let {
    data,
    state: controlState,
    actions,
  }: {
    data: {
      mode: ProjectMapCanvasMode;
      summaryText: string;
      fitKey: string;
    };
    state: {
      isCriticalOnly: boolean;
      isAllLanesCollapsed: boolean;
      isAllTreeExpanded: boolean;
      isCrossLinksVisible: boolean;
      isFullCanvas?: boolean;
    };
    actions: {
      onToggleCritical: () => void;
      onToggleAllLanes: () => void;
      onToggleAllTree: () => void;
      onToggleCrossLinks: () => void;
      onToggleFullscreen?: () => void;
    };
  } = $props();

  const flow = useSvelteFlow();
  let lastFitKey = '';

  $effect(() => {
    const key = data.fitKey;
    if (!key || key === lastFitKey) return;
    lastFitKey = key;
    const timer = setTimeout(() => {
      void flow.fitView({ padding: 0.16, duration: 220 });
    }, 40);

    return () => clearTimeout(timer);
  });
</script>

<Panel
  position="top-right"
  class="rounded-box bg-card shadow-card flex flex-wrap items-center gap-1 p-1"
>
  {#if data.mode === 'timeline'}
    <ActionButton
      data={{ label: 'Caminho crítico' }}
      ui={{
        variant: controlState.isCriticalOnly ? 'primary' : 'ghost',
        size: 'sm',
        icon: AlertTriangle,
      }}
      actions={{ onClick: actions.onToggleCritical }}
    />
    <ActionButton
      data={{ label: controlState.isAllLanesCollapsed ? 'Expandir raias' : 'Recolher raias' }}
      ui={{
        variant: 'ghost',
        size: 'sm',
        icon: controlState.isAllLanesCollapsed ? ChevronsUpDown : ChevronsDownUp,
      }}
      actions={{ onClick: actions.onToggleAllLanes }}
    />
  {:else if data.mode === 'tree'}
    <ActionButton
      data={{ label: controlState.isAllTreeExpanded ? 'Recolher todos' : 'Expandir todos' }}
      ui={{
        variant: 'ghost',
        size: 'sm',
        icon: controlState.isAllTreeExpanded ? ChevronsDownUp : ChevronsUpDown,
      }}
      actions={{ onClick: actions.onToggleAllTree }}
    />
  {:else if data.mode === 'constellation'}
    <ActionButton
      data={{ label: 'Dependências cruzadas' }}
      ui={{
        variant: controlState.isCrossLinksVisible ? 'secondary' : 'ghost',
        size: 'sm',
        icon: GitBranch,
      }}
      actions={{ onClick: actions.onToggleCrossLinks }}
    />
  {/if}

  <ActionButton
    data={{ label: 'Enquadrar' }}
    ui={{ variant: 'ghost', size: 'sm', icon: Maximize }}
    actions={{ onClick: () => void flow.fitView({ padding: 0.16, duration: 240 }) }}
  />

  {#if actions.onToggleFullscreen}
    <ActionButton
      data={{ label: controlState.isFullCanvas ? 'Sair da tela cheia' : 'Tela cheia' }}
      ui={{
        variant: 'ghost',
        size: 'sm',
        icon: controlState.isFullCanvas ? Minimize2 : Maximize2,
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
    actions={{ onClick: () => void flow.fitView({ padding: 0.16, duration: 240 }) }}
  />
</Panel>

{#if data.summaryText}
  <Panel position="bottom-center">
    <div
      class="rounded-full bg-card text-muted-foreground shadow-card px-3.5 py-1.5 text-xs font-medium tabular-nums"
    >
      {data.summaryText}
    </div>
  </Panel>
{/if}
