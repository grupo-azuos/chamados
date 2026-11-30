<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';

  import ComputerSearchField from './azuos-computer-search-field.svelte';

  const departments = ['Comercial', 'Fiscal', 'Recepção', 'Diretoria'];
  const options = Array.from({ length: 40 }, (_, index) => {
    const code = `MAQUINA-${String(index + 1).padStart(2, '0')}`;
    const name = index % 3 === 0 ? code : `Mesa ${index + 1} do ${departments[index % 4]}`;

    return {
      value: String(index + 1),
      label: name === code ? code : `${name} (${code})`,
      name,
      code,
      department: departments[index % 4],
    };
  });
  const extraOption = { value: '', label: 'Outro equipamento (fora do inventário)' };
  const actions = { onChange: () => {} };
  const ui = { ariaLabel: 'Equipamento', dialogTitle: 'Escolher o equipamento' };

  const { Story } = defineMeta({
    title: 'Components/AzuosComputerSearchField',
    component: ComputerSearchField,
    parameters: { layout: 'padded' },
  });
</script>

<!-- Com uma máquina escolhida: a busca abre o diálogo padrão, e Aplicar confirma o rascunho. -->
<Story name="Default" args={{ data: { value: '2', options, extraOption }, ui, actions }} />

<!-- Nada escolhido ainda: o texto de apoio no lugar da máquina. -->
<Story name="Empty" args={{ data: { value: '999', options, extraOption }, ui, actions }} />

<!-- Carregando as máquinas: o campo espera, sem abrir. -->
<Story name="Loading" args={{ data: { value: '', options: [], extraOption }, ui, state: { isLoading: true }, actions }} />

<!-- Caso limite: nome muito comprido num campo estreito — corta com "…", sem alargar o formulário. -->
<Story name="LongNameNarrow" asChild>
  <div class="w-[260px]">
    <ComputerSearchField
      data={{
        value: '1',
        options: [
          {
            value: '1',
            label: 'Estação do fechamento contábil da sala dos fundos (CONTABIL-FECHAMENTO-03)',
            name: 'Estação do fechamento contábil da sala dos fundos',
            code: 'CONTABIL-FECHAMENTO-03',
            department: 'Departamento de contabilidade e fiscal',
          },
        ],
        extraOption,
      }}
      {ui}
      {actions}
    />
  </div>
</Story>
