<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import { type SoftwareProjectFormModel } from '$lib/hooks/use-software-project-form/use-software-project-form.svelte';
  import ProjectFormDialog from './azuos-project-form-dialog.svelte';

  const mockModel: SoftwareProjectFormModel = {
    data: {
      mode: 'create',
      statusOptions: [
        { value: 'Em homologação', label: 'Em homologação' },
        { value: 'Em uso', label: 'Em uso' },
      ],
      fields: {
        name: { value: '', error: null },
        description: { value: '', error: null },
        repositoryUrl: { value: '', error: null },
        status: { value: '', error: null },
        color: { value: 'blue', error: null },
        responsibleId: { value: '', error: null },
        targetDate: { value: '', error: null },
        currentFocus: { value: '', error: null },
      },
      responsiblePeople: [
        { id: 'u-ana', name: 'Ana Exemplo', photo: null },
        { id: 'u-bia', name: 'Bia Teste', photo: null },
      ],
      responsibleOptions: [
        { value: '', label: '(Sem responsável)' },
        { value: 'u-ana', label: 'Ana Exemplo' },
        { value: 'u-bia', label: 'Bia Teste' },
      ],
    },
    state: {
      isSubmitting: false,
      isLoadingStatuses: false,
      isCreatingStatus: false,
      statusError: null,
      error: null,
    },
    actions: {
      onChange: fn(),
      onBlur: fn(),
      onSubmit: fn(),
      onCreateStatus: fn(),
    },
  };

  const { Story } = defineMeta({
    title: 'Features/System/AzuosProjectFormDialog',
    component: ProjectFormDialog,
  });
</script>

<Story
  name="Create"
  args={{
    open: true,
    model: mockModel,
    onClose: fn(),
  }}
/>

<Story
  name="WithResponsibleAndPlan"
  args={{
    open: true,
    model: {
      ...mockModel,
      data: {
        ...mockModel.data,
        mode: 'edit',
        fields: {
          ...mockModel.data.fields,
          responsibleId: { value: 'u-ana', error: null },
          targetDate: { value: '2026-12-20', error: null },
          currentFocus: { value: 'Finalizando visão em Clusters para o gestor', error: null },
        },
      },
    },
    onClose: fn(),
  }}
/>

<Story
  name="WithError"
  args={{
    open: true,
    model: {
      ...mockModel,
      state: { ...mockModel.state, error: 'O nome do sistema já está em uso.' },
    },
    onClose: fn(),
  }}
/>
