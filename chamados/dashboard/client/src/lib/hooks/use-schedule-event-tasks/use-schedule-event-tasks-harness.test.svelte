<script lang="ts">
  import { QueryClient, setQueryClientContext } from '@tanstack/svelte-query';

  import {
    useScheduleEventTasksModel,
    type ScheduleEventTasksModel,
  } from './use-schedule-event-tasks.svelte';

  /** Apoio para montar o view-model dentro de um contexto Svelte + TanStack Query. */
  let {
    eventId = null,
    onReady,
  }: {
    eventId?: number | null;
    onReady: (model: ScheduleEventTasksModel) => void;
  } = $props();

  setQueryClientContext(new QueryClient({ defaultOptions: { queries: { retry: false } } }));

  // svelte-ignore state_referenced_locally
  onReady(useScheduleEventTasksModel(eventId));
</script>
