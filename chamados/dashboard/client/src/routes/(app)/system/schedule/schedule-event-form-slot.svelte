<script lang="ts">
  import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';
  import { type SoftwareScheduleEvent } from '@template/shared/schemas/software-schedule.schema';

  import { useScheduleEventTasksModel } from '$lib/hooks/use-schedule-event-tasks/use-schedule-event-tasks.svelte';
  import { useSoftwareScheduleFormModel } from '$lib/hooks/use-software-schedule-form/use-software-schedule-form.svelte';
  import ScheduleEventDialog from './components/azuos-schedule-event-dialog/azuos-schedule-event-dialog.svelte';

  let {
    event = null,
    defaultDate,
    defaultStartTime,
    projects = [],
    onDelete,
    deleteError = null,
    isDeleting = false,
    onClose,
  }: {
    event: SoftwareScheduleEvent | null;
    defaultDate?: string;
    defaultStartTime?: string;
    projects?: SoftwareProject[];
    onDelete?: () => void;
    deleteError?: string | null;
    isDeleting?: boolean;
    onClose: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const tasks = useScheduleEventTasksModel(event?.id ?? null);
  // svelte-ignore state_referenced_locally
  const model = useSoftwareScheduleFormModel({
    event,
    defaultDate,
    defaultStartTime,
    afterSave: (saved) => tasks.actions.onFlushPending(saved.id),
    onSaved: onClose,
  });
</script>

<ScheduleEventDialog
  open={true}
  {model}
  {projects}
  {tasks}
  {onDelete}
  {deleteError}
  {isDeleting}
  {onClose}
/>
