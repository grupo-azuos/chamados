<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-map-controls.svelte';

  /**
   * Controles flutuantes padrão dos mapas (Projetos, Tarefas e Rastreabilidade): barra superior
   * com ações contextuais opcionais, Enquadrar e Tela cheia, zoom vertical à esquerda e pílula de
   * resumo na base.
   */
  const { Story } = defineMeta({
    title: 'Components/AzuosMapControls',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  import '@xyflow/svelte/dist/style.css';

  import AlertTriangle from '@lucide/svelte/icons/alert-triangle';
  import { Background, SvelteFlow, SvelteFlowProvider } from '@xyflow/svelte';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';

  const onToggleFullscreen = fn();
  const onExtraClick = fn();
  let nodes = $state.raw([
    { id: '1', position: { x: 80, y: 80 }, data: { label: 'Nó de exemplo' } },
  ]);
  let edges = $state.raw([]);
</script>

<Story name="Default">
  {#snippet template()}
    <div class="rounded-surface bg-card shadow-card h-96 overflow-hidden">
      <SvelteFlowProvider>
        <SvelteFlow bind:nodes bind:edges fitView proOptions={{ hideAttribution: true }}>
          <Background gap={24} />
          <Component
            data={{ summaryText: '4 máquinas · 8 chamados · 2 tarefas' }}
            actions={{ onToggleFullscreen }}
          />
        </SvelteFlow>
      </SvelteFlowProvider>
    </div>
  {/snippet}
</Story>

<Story name="WithContextualActions">
  {#snippet template()}
    <div class="rounded-surface bg-card shadow-card h-96 overflow-hidden">
      <SvelteFlowProvider>
        <SvelteFlow bind:nodes bind:edges fitView proOptions={{ hideAttribution: true }}>
          <Background gap={24} />
          <Component
            data={{ summaryText: '6 projetos · 18 entregas' }}
            actions={{ onToggleFullscreen }}
          >
            <ActionButton
              data={{ label: 'Caminho crítico' }}
              ui={{ variant: 'primary', size: 'sm', icon: AlertTriangle }}
              actions={{ onClick: onExtraClick }}
            />
          </Component>
        </SvelteFlow>
      </SvelteFlowProvider>
    </div>
  {/snippet}
</Story>

<Story name="FullscreenActive">
  {#snippet template()}
    <div class="rounded-surface bg-card shadow-card h-96 overflow-hidden">
      <SvelteFlowProvider>
        <SvelteFlow bind:nodes bind:edges fitView proOptions={{ hideAttribution: true }}>
          <Background gap={24} />
          <Component
            data={{ summaryText: '4 máquinas · 8 chamados' }}
            state={{ isFullscreen: true }}
            actions={{ onToggleFullscreen }}
          />
        </SvelteFlow>
      </SvelteFlowProvider>
    </div>
  {/snippet}
</Story>

<Story name="WithoutFullscreenOrSummary">
  {#snippet template()}
    <div class="rounded-surface bg-card shadow-card h-96 overflow-hidden">
      <SvelteFlowProvider>
        <SvelteFlow bind:nodes bind:edges fitView proOptions={{ hideAttribution: true }}>
          <Background gap={24} />
          <Component />
        </SvelteFlow>
      </SvelteFlowProvider>
    </div>
  {/snippet}
</Story>

<Story name="LongSummaryText">
  {#snippet template()}
    <div class="rounded-surface bg-card shadow-card h-96 overflow-hidden">
      <SvelteFlowProvider>
        <SvelteFlow bind:nodes bind:edges fitView proOptions={{ hideAttribution: true }}>
          <Background gap={24} />
          <Component
            data={{
              summaryText:
                '12 máquinas · 60 chamados · 14 itens de estoque · 5 descartes · 9 tarefas',
            }}
            actions={{ onToggleFullscreen }}
          />
        </SvelteFlow>
      </SvelteFlowProvider>
    </div>
  {/snippet}
</Story>
