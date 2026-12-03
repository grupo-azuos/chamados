<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-traceability-picker.svelte';

  /** Escolher o ponto de partida da Rastreabilidade: a busca de "Máquinas do chamado", escolha única. */
  const { Story } = defineMeta({
    title: 'Components/AzuosTraceabilityPicker',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const actions = { onSearch: fn(), onDepartmentChange: fn(), onPick: fn(), onClose: fn() };
  const machines = [
    {
      id: '4',
      title: 'Computador 04',
      subtitle: 'PARALEGAL-D04',
      detail: 'Ana Souza · Paralegal',
      departmentKey: '7',
      isOnline: true,
    },
    {
      id: '5',
      title: 'Computador 05',
      subtitle: 'PARALEGAL-D05',
      detail: 'Sem responsável · Paralegal',
      departmentKey: '7',
      isOnline: false,
    },
  ];
  const people = [
    {
      id: 'u1',
      title: 'Ana Souza',
      subtitle: null,
      detail: '2 máquinas',
      departmentKey: null,
      person: { id: 'u1', name: 'Ana Souza', photo: null },
    },
    {
      id: 'u2',
      title: 'Isabella da Purificação Rocha de Oliveira Santos',
      subtitle: null,
      detail: 'Sem máquina',
      departmentKey: null,
      person: { id: 'u2', name: 'Isabella da Purificação Rocha de Oliveira Santos', photo: null },
    },
  ];
  const base = {
    selectedId: '4',
    search: '',
    department: '',
    departments: [{ value: '7', label: 'Paralegal' }],
  };
</script>

<Story name="Computer" args={{ data: { ...base, focus: 'computer', picks: machines }, actions }} />
<Story
  name="PersonSelected"
  args={{ data: { ...base, focus: 'person', selectedId: 'u1', picks: people }, actions }}
/>
<Story
  name="Loading"
  args={{ data: { ...base, focus: 'person', selectedId: '', picks: [] }, state: { isOpen: true, isLoading: true }, actions }}
/>
<Story
  name="Error"
  args={{
    data: { ...base, focus: 'person', selectedId: '', picks: [] },
    state: { isOpen: true, error: 'Não consegui ler as pessoas no diretório.' },
    actions,
  }}
/>
<Story
  name="Empty"
  args={{ data: { ...base, focus: 'department', selectedId: '', picks: [] }, actions }}
/>
