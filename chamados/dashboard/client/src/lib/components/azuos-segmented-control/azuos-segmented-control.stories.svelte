<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';

  import SegmentedControl from './azuos-segmented-control.svelte';

  const options = [
    { value: 'open', label: 'Abertos' },
    { value: 'waiting', label: 'Aguardando' },
    { value: 'done', label: 'Resolvidos' },
  ];

  const { Story } = defineMeta({
    title: 'Components/AzuosSegmentedControl',
    component: SegmentedControl,
    parameters: { layout: 'padded' },
  });
</script>

<Story
  name="Default"
  args={{ data: { value: 'open', options }, ui: { ariaLabel: 'Recorte' }, actions: { onChange: () => {} } }}
/>

<Story
  name="Prominent"
  args={{
    data: { value: 'waiting', options },
    ui: { ariaLabel: 'Recorte', variant: 'prominent' },
    actions: { onChange: () => {} },
  }}
/>

<Story
  name="Disabled"
  args={{
    data: { value: 'open', options },
    ui: { ariaLabel: 'Recorte' },
    state: { isDisabled: true },
    actions: { onChange: () => {} },
  }}
/>

<!-- Caso limite: muitas opções num celular. Numa linha só: rola por dentro, com a seta na ponta. -->
<Story name="ManyOnPhone" asChild>
  <div class="w-[320px]">
    <SegmentedControl
      data={{
        value: 'a',
        options: [
          { value: 'a', label: 'Faltam documentos' },
          { value: 'b', label: 'Prontas para concluir' },
          { value: 'c', label: 'Concluídas' },
        ],
      }}
      ui={{ ariaLabel: 'Recorte' }}
      actions={{ onChange: () => {} }}
    />
  </div>
</Story>

<!-- Caso limite: os seis tipos de manutenção num diálogo estreito. O trilho fica numa linha, na
     largura do diálogo, e rola por dentro; a seta da ponta aparece do lado em que há mais. Nada
     passa da borda nem é cortado na lateral. -->
<Story name="ManyOptionsInNarrowDialog" asChild>
  <fieldset class="bg-card rounded-dialog flex w-[420px] flex-col gap-3 p-6 shadow-card">
    <legend class="sr-only">O serviço</legend>
    <SegmentedControl
      data={{
        value: 'cleaning',
        options: [
          { value: 'preventive', label: 'Preventiva' },
          { value: 'corrective', label: 'Corretiva' },
          { value: 'part_replacement', label: 'Troca de peça' },
          { value: 'reinstall', label: 'Reinstalação' },
          { value: 'cleaning', label: 'Limpeza' },
          { value: 'other', label: 'Outro' },
        ],
      }}
      ui={{ ariaLabel: 'Tipo de manutenção' }}
      actions={{ onChange: () => {} }}
    />
  </fieldset>
</Story>
