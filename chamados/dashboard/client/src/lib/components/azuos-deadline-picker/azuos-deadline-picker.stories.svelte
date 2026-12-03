<script module>
  import { defineMeta } from '@storybook/addon-svelte-csf';

  import AzuosDeadlinePicker from './azuos-deadline-picker.svelte';

  const { Story } = defineMeta({
    title: 'Primitives/AzuosDeadlinePicker',
    component: AzuosDeadlinePicker,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  let interactiveValue = $state<string | null>(null);
  let fieldValue = $state<string | null>('2026-12-05');
</script>

<Story name="Default">
  <div class="p-4">
    <AzuosDeadlinePicker
      data={{
        value: interactiveValue,
        today: '2026-12-02',
        ariaLabel: 'Definir prazo da tarefa',
      }}
      actions={{ onChange: (next) => (interactiveValue = next) }}
    />
  </div>
</Story>

<Story name="WithDeadline">
  <div class="p-4">
    <AzuosDeadlinePicker
      data={{
        value: '2026-12-05',
        today: '2026-12-02',
        label: 'Vence 05/12/2026',
        ariaLabel: 'Alterar prazo da tarefa',
      }}
      ui={{ tone: 'warning', size: 'sm' }}
      actions={{ onChange: () => {} }}
    />
  </div>
</Story>

<Story name="OverdueTrigger">
  <div class="p-4">
    <AzuosDeadlinePicker
      data={{
        value: '2026-11-28',
        today: '2026-12-02',
        label: 'Atrasada · 28/11/2026',
        ariaLabel: 'Alterar prazo atrasado',
      }}
      ui={{ tone: 'danger', size: 'md' }}
      actions={{ onChange: () => {} }}
    />
  </div>
</Story>

<Story name="FieldVariant">
  <div class="max-w-md p-4">
    <AzuosDeadlinePicker
      data={{
        value: fieldValue,
        min: '2026-12-02',
        today: '2026-12-02',
        name: 'dueDate',
        ariaLabel: 'Prazo da tarefa',
      }}
      ui={{ variant: 'field' }}
      actions={{ onChange: (next) => (fieldValue = next) }}
    />
  </div>
</Story>

<Story name="WithMinimumDateAndError">
  <div class="max-w-md p-4">
    <AzuosDeadlinePicker
      data={{
        value: null,
        min: '2026-12-06',
        today: '2026-12-02',
        ariaLabel: 'Prazo com início futuro',
      }}
      ui={{ variant: 'field' }}
      state={{ error: 'O prazo não pode ser antes do início' }}
      actions={{ onChange: () => {} }}
    />
  </div>
</Story>

<Story name="SavingState">
  <div class="p-4">
    <AzuosDeadlinePicker
      data={{
        value: '2026-12-05',
        today: '2026-12-02',
        label: 'Vence 05/12/2026',
        ariaLabel: 'Salvando prazo',
      }}
      ui={{ tone: 'warning' }}
      state={{ isSaving: true }}
      actions={{ onChange: () => {} }}
    />
  </div>
</Story>

<Story name="DisabledState">
  <div class="p-4">
    <AzuosDeadlinePicker
      data={{
        value: null,
        today: '2026-12-02',
        ariaLabel: 'Prazo bloqueado',
      }}
      state={{ isDisabled: true }}
      actions={{ onChange: () => {} }}
    />
  </div>
</Story>

<Story name="LongLabel">
  <div class="max-w-44 p-4">
    <AzuosDeadlinePicker
      data={{
        value: '2026-12-30',
        today: '2026-12-02',
        label: 'Atrasada há muitos dias · 30/12/2026',
        ariaLabel: 'Prazo com texto longo',
      }}
      ui={{ tone: 'danger', size: 'sm' }}
      actions={{ onChange: () => {} }}
    />
  </div>
</Story>
