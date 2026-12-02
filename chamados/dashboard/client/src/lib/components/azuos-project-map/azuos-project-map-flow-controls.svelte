<!--
  @component
  CONTROLES FLUTUANTES DO MAPA DE PROJETOS — usa o componente canônico `AzuosMapControls` (zoom
  vertical, Enquadrar, Tela cheia e pílula de resumo) acrescido dos botões contextuais de cada
  modo do mapa (Caminho crítico, Recolher raias, Expandir todos e Dependências cruzadas).
-->
<script lang="ts">
  import AlertTriangle from '@lucide/svelte/icons/alert-triangle';
  import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
  import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
  import GitBranch from '@lucide/svelte/icons/git-branch';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import MapControls from '$lib/components/azuos-map-controls/azuos-map-controls.svelte';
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
</script>

<MapControls
  data={{ summaryText: data.summaryText, fitKey: data.fitKey }}
  state={{ isFullCanvas: controlState.isFullCanvas }}
  actions={{ onToggleFullscreen: actions.onToggleFullscreen }}
>
  {#snippet extra()}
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
  {/snippet}
</MapControls>
