<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
  import { fn } from 'storybook/test';

  import Component from './azuos-inventory-detail-dialog.svelte';

  /**
   * Diálogo somente leitura de um item do Inventário/Patrimônio aberto sobre o mapa de
   * Rastreabilidade, cobrindo estados de carregamento, erro, item mínimo e texto longo.
   */
  const { Story } = defineMeta({
    title: 'Features/Traceability/AzuosInventoryDetailDialog',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const BASE_ITEM: InventoryItem = {
    id: 8,
    name: 'Cadeira Presidente Ergonômica',
    category: 'furniture',
    unit: 'unit',
    location: 'Sala 02 · Estação 04',
    department: 'Paralegal',
    userId: 'u-ana',
    userName: 'Ana Exemplo',
    code: 'PAT-0042',
    note: 'Braço esquerdo ajustado na revisão de outubro.',
    photoUrl: null,
    balance: 1,
    createdAt: '2026-10-01T12:00:00.000Z',
    createdBy: 'manutencao@empresa.com.br',
    updatedAt: null,
    updatedBy: null,
    archive: null,
  };

  const actions = { onClose: fn(), onOpenInventory: fn() };
</script>

<Story name="Default" args={{ data: { item: BASE_ITEM }, actions }} />
<Story name="Loading" args={{ data: { item: null }, state: { isLoading: true }, actions }} />
<Story
  name="Error"
  args={{
    data: { item: null },
    state: { error: 'Não foi possível carregar os detalhes do patrimônio.' },
    actions,
  }}
/>
<Story
  name="MinimalWithoutMetadata"
  args={{
    data: {
      item: {
        ...BASE_ITEM,
        code: null,
        location: null,
        department: null,
        userId: null,
        userName: null,
        note: null,
      },
    },
    actions: { onClose: fn() },
  }}
/>
<Story
  name="LongTextEdgeCase"
  args={{
    data: {
      item: {
        ...BASE_ITEM,
        name: 'Estação de trabalho articulada com regulagem elétrica de altura e suporte duplo de monitores',
        note: 'Histórico extenso de uso compartilhado entre as salas do segundo andar, com revisão preventiva agendada para o próximo semestre e conferência anual de etiqueta patrimonial.',
      },
    },
    actions,
  }}
/>
