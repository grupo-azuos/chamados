<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import type { ComponentProps } from 'svelte';
  import { fn } from 'storybook/test';

  import OptionPicker from './azuos-option-picker.svelte';

  const priorities = [
    { value: 'low', label: 'Baixa', tone: 'neutral' as const },
    { value: 'medium', label: 'Média', tone: 'warning' as const },
    { value: 'high', label: 'Alta', tone: 'danger' as const },
  ];

  const departments = [
    'Analyze',
    'Certificado',
    'Comercial',
    'Contábil',
    'CS',
    'Financeiro',
    'Fiscal',
    'Paralegal',
    'Pessoal',
    'Recepção',
    'RH',
  ].map((label) => ({ value: label.toLowerCase(), label }));

  /* Pessoas inventadas: uma com foto, as outras com as iniciais. */
  const people = [
    { value: 'ana', label: 'Ana Souza', personName: 'Ana Souza', avatarUrl: 'https://i.pravatar.cc/64?img=5' },
    { value: 'caio', label: 'Caio Ribeiro', personName: 'Caio Ribeiro', avatarUrl: null },
    { value: 'dani', label: 'Dani Albuquerque', personName: 'Dani Albuquerque' },
  ];
  const manyPeople = [
    ...people,
    ...departments.map((option) => ({ ...option, personName: option.label })),
  ];

  const baseArgs = {
    data: { value: '', options: priorities },
    ui: { ariaLabel: 'Urgência', allLabel: 'Qualquer urgência' },
    actions: { onChange: fn() },
  };

  const { Story } = defineMeta({
    title: 'Components/AzuosOptionPicker',
    component: OptionPicker,
  });
</script>

{#snippet inBox(args: ComponentProps<typeof OptionPicker>)}
  <div class="w-72">
    <OptionPicker {...args} />
  </div>
{/snippet}

<Story name="Default" args={baseArgs} template={inBox} />

<Story
  name="PillSelected"
  args={{ ...baseArgs, data: { value: 'high', options: priorities } }}
  template={inBox}
/>

<!-- Muitas opções vira botão com busca em balão, em vez de uma parede de pastilhas. -->
<Story
  name="ManyOptionsOpensCombo"
  args={{
    data: { value: 'rh', options: departments },
    ui: { ariaLabel: 'Departamento', allLabel: 'Todos os departamentos' },
    actions: { onChange: fn() },
  }}
  template={inBox}
/>

<Story name="Disabled" args={{ ...baseArgs, state: { isDisabled: true } }} template={inBox} />

<!-- Dois grupos na mesma lista: os departamentos do RH e, depois da linha, os que existem só aqui. -->
<Story
  name="GroupedWithDivider"
  args={{
    data: {
      value: '',
      options: [
        { value: 'Comercial', label: 'Comercial' },
        { value: 'Contábil', label: 'Contábil' },
        { value: 'Fiscal', label: 'Fiscal' },
        { value: 'ANALYZE', label: 'ANALYZE', separatorBefore: true },
        { value: 'CERTIFICADO', label: 'CERTIFICADO' },
        { value: 'RECEPÇÃO', label: 'RECEPÇÃO' },
      ],
    },
    ui: { ariaLabel: 'Departamento', mode: 'combobox' },
    actions: { onChange: () => {} },
  }}
  template={inBox}
/>

<Story
  name="SelectedNameTooltip"
  args={{
    data: {
      value: '1',
      options: [{ value: '1', label: 'Sala de atendimento compartilhada (ATENDIMENTO-ESTACAO-04)' }],
    },
    ui: { ariaLabel: 'Máquina', mode: 'combobox', fullWidth: true, showSelectedTooltip: true },
    actions: { onChange: fn() },
  }}
  template={inBox}
/>
<Story
  name="SearchWithFewOptions"
  args={{ ...baseArgs, ui: { ...baseArgs.ui, mode: 'combobox', fullWidth: true } }}
  template={inBox}
/>

<!-- Pessoas pelo rosto: a foto (ou as iniciais, sem foto) no lugar do ícone — o filtro de responsável. -->
<Story
  name="PeopleWithPhoto"
  args={{
    data: {
      value: 'u-ana',
      options: [
        { value: 'none', label: '(Sem responsável)' },
        { value: 'u-ana', label: 'Ana Lima', avatar: { name: 'Ana Lima', url: null }, separatorBefore: true },
        { value: 'u-bia', label: 'Bia Costa', avatar: { name: 'Bia Costa', url: null } },
      ],
    },
    ui: { ariaLabel: 'Responsável', allLabel: 'Todos os responsáveis', mode: 'combobox', searchPlaceholder: 'Buscar pessoa…' },
    actions: { onChange: () => {} },
  }}
  template={inBox}
/>

<!-- Num formulário, o combo estica igual ao campo ao lado — nunca fica mais estreito. -->
<Story
  name="FullWidthInForm"
  args={{
    data: { value: 'rh', options: departments },
    ui: { ariaLabel: 'Departamento', fullWidth: true },
    actions: { onChange: fn() },
  }}
  template={inBox}
/>

<!-- A pastilha também veste `h-10` num formulário, pra bater com o campo de texto ao lado. -->
<Story
  name="FullWidthPillsInForm"
  args={{ ...baseArgs, ui: { ariaLabel: 'Urgência', fullWidth: true } }}
  template={inBox}
/>

<!-- O texto da busca vira OPÇÃO NOVA da lista: o botão diz "Cadastrar", não "Usar". -->
<Story
  name="RegisterCustomValue"
  args={{ data: { value: 'printer', options: [{ value: 'printer', label: 'Impressora' }, { value: 'other', label: 'Outro' }] },
    ui: { ariaLabel: 'Tipo do problema', fullWidth: true, mode: 'combobox', allowCustomValue: true, customValueAction: 'Cadastrar' },
    actions: { onChange: fn(), onCustomValue: fn() } }}
/>

<Story
  name="AllowCustomValue"
  args={{ data: { value: 'Equipe externa', options: [{ value: 'p-1', label: 'Ana Exemplo · ana@exemplo.invalid' }] },
    ui: { ariaLabel: 'Responsável', fullWidth: true, allowCustomValue: true, selectedLabel: 'Equipe externa' },
    actions: { onChange: fn(), onCustomValue: fn() } }}
/>

<!-- Seletor de pessoa: a foto (ou as iniciais) vem antes do nome, no botão e em cada linha. -->
<Story name="WithPeople" args={{ ...baseArgs, data: { value: 'ana', options: manyPeople }, ui: { ariaLabel: 'Responsável' } }} template={inBox} />

<!-- Caso limite: o filtro de contexto numa caixa estreita. As pastilhas ficam numa linha só (as
     bolinhas não descem para uma segunda linha); o que não cabe rola por dentro, e a seta da
     ponta avisa que há mais. -->
<Story
  name="ContextsOnOneLine"
  args={{
    data: {
      value: '',
      options: [
        { value: 'infra', label: 'Infraestrutura', tone: 'info' as const },
        { value: 'system', label: 'Sistema', tone: 'brand' as const },
        { value: 'maintenance', label: 'Manutenção', tone: 'warning' as const },
      ],
    },
    ui: { ariaLabel: 'Filtrar por contexto', allLabel: 'Todos os contextos' },
    actions: { onChange: fn() },
  }}
  template={inBox}
/>
