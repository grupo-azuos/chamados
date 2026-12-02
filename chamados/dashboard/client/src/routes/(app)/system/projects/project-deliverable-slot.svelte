<script lang="ts">
  import {
    type DeliverableEditable,
    useSoftwareProjectDeliverableFormModel,
  } from '$lib/hooks/use-software-project-deliverable-form/use-software-project-deliverable-form.svelte';
  import DeliverableDialog from './components/azuos-project-deliverable-dialog/azuos-project-deliverable-dialog.svelte';

  let {
    projectId,
    projectName = null,
    deliverable = null,
    onClose,
  }: {
    projectId: number;
    projectName?: string | null;
    deliverable?: DeliverableEditable | null;
    onClose: () => void;
  } = $props();

  const model = useSoftwareProjectDeliverableFormModel({
    projectId,
    deliverable,
    onSaved: onClose,
  });
</script>

<DeliverableDialog open={true} {projectName} {model} {onClose} />
