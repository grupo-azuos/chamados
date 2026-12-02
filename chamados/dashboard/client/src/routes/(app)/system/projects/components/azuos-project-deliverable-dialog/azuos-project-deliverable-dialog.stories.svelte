<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import { type SoftwareProjectDeliverableFormModel } from '$lib/hooks/use-software-project-deliverable-form/use-software-project-deliverable-form.svelte';
  import DeliverableDialog from './azuos-project-deliverable-dialog.svelte';

  const baseModel: SoftwareProjectDeliverableFormModel = {
    data: {
      mode: 'create',
      fields: {
        title: { value: '', error: null },
        description: { value: '', error: null },
        status: { value: 'in_progress', error: null },
        dueDate: { value: '2026-12-12', error: null },
        ownerId: { value: 'u-ana', error: null },
      },
      people: [
        { id: 'u-ana', name: 'Ana Exemplo', photo: null },
        { id: 'u-bruno', name: 'Bruno Teste', photo: null },
      ],
    },
    state: {
      isSubmitting: false,
      isDeleting: false,
      error: null,
    },
    actions: {
      onChange: fn(),
      onBlur: fn(),
      onSubmit: fn(),
      onDelete: fn(),
    },
  };

  const { Story } = defineMeta({
    title: 'Features/System/AzuosProjectDeliverableDialog',
    component: DeliverableDialog,
  });
</script>

<Story
  name="Create"
  args={{ open: true, projectName: 'Portal do Cliente', model: baseModel, onClose: fn() }}
/>

<Story
  name="Edit"
  args={{
    open: true,
    projectName: 'Portal do Cliente',
    model: {
      ...baseModel,
      data: {
        ...baseModel.data,
        mode: 'edit',
        fields: {
          ...baseModel.data.fields,
          title: { value: 'Mapa em Clusters e Timeline', error: null },
        },
      },
    },
    onClose: fn(),
  }}
/>
