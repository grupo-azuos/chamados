<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';

  import ComputerDisposalDialog from './azuos-computer-disposal-dialog.svelte';

  const data = {
    computerName: 'RECEPCAO-09',
    reasons: [
      { value: 'Placa-mãe queimada', label: 'Placa-mãe queimada' },
      { value: 'Obsolescência', label: 'Obsolescência' },
    ],
  };

  const actions = { onConfirm: () => {}, onCreateReason: () => {}, onCancel: () => {} };

  const { Story } = defineMeta({
    title: 'Composers/AzuosComputerDisposalDialog',
    component: ComputerDisposalDialog,
  });
</script>

<Story name="Default" args={{ data, state: { isOpen: true }, actions }} />

<Story name="Confirming" args={{ data, state: { isOpen: true, isConfirming: true }, actions }} />

<!-- Recusa do servidor: o diálogo continua aberto, com o que foi escolhido. -->
<Story
  name="Error"
  args={{
    data,
    state: { isOpen: true, error: 'Você não tem permissão para alterar o cadastro.' },
    actions,
  }}
/>

<Story name="Closed" args={{ data, state: { isOpen: false }, actions }} />

<!-- CASO LIMITE: nome de máquina comprido dentro da frase de explicação. -->
<Story
  name="Long machine name"
  args={{
    data: { computerName: 'PARALEGAL-11-ESTACAO-COMPARTILHADA' },
    state: { isOpen: true },
    actions,
  }}
/>

<Story name="ChooseMachine" args={{ data: { computers: [{ value: '9', label: 'Máquina da recepção', code: 'RECEP-09' }] }, state: { isOpen: true }, actions }} />
<Story name="LoadingMachines" args={{ data: { computers: [] }, state: { isOpen: true, isLoadingComputers: true }, actions }} />
<Story name="NoMachines" args={{ data: { computers: [] }, state: { isOpen: true }, actions }} />
