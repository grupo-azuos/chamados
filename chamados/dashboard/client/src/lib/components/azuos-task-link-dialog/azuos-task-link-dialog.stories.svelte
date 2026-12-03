<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-task-link-dialog.svelte';

  const { Story } = defineMeta({
    title: 'Components/AzuosTaskLinkDialog',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const actions = { onKindChange: fn(), onSearch: fn(), onToggle: fn(), onConfirm: fn(), onClose: fn() };
  const options = [
    { id: 2, label: 'Computador 02' },
    { id: 3, label: 'Computador 03' },
    { id: 4, label: 'Notebook 01' },
  ];
</script>

<Story name="Default" args={{ data: { kind: 'computer', term: '', options, selectedIds: [3] }, state: { isOpen: true }, actions }} />
<Story name="Buscando" args={{ data: { kind: 'ticket', term: 'impressora', options: [], selectedIds: [] }, state: { isOpen: true, isSearching: true }, actions }} />
<Story name="SemResultado" args={{ data: { kind: 'part', term: 'xyz', options: [], selectedIds: [] }, state: { isOpen: true }, actions }} />
<Story
  name="SystemModuleKinds"
  args={{
    data: {
      kind: 'schedule_event',
      term: 'deploy',
      kinds: ['ticket', 'schedule_event', 'project', 'project_deliverable'],
      options: [
        { id: 7, label: '10/12/2026 · Janela de deploy (Paralegal)' },
        { id: 8, label: '12/12/2026 · Revisão do portal (admin-console)' },
      ],
      hasMoreOptions: true,
      selectedIds: [7],
    },
    state: { isOpen: true },
    actions,
  }}
/>
<Story
  name="LongLabelSingleOption"
  args={{
    data: {
      kind: 'project_deliverable',
      term: '',
      kinds: ['ticket', 'schedule_event', 'project', 'project_deliverable'],
      options: [
        {
          id: 19,
          label:
            'controle-folha-pagamento · Entrega consolidada de auditoria e exportação mensal de competências · 20/12/2026',
        },
      ],
      selectedIds: [],
    },
    state: { isOpen: true },
    actions,
  }}
/>
