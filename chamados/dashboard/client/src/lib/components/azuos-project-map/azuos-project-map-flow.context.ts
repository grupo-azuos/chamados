import { getContext, setContext } from 'svelte';

export type ProjectMapFlowContext = {
  onSelectItem: (key: string) => void;
  onToggleLane: (projectId: number) => void;
  onAddDeliverable?: (projectId: number, projectName: string) => void;
  canEdit: () => boolean;
  isCentral: () => boolean;
};

const CONTEXT_KEY = Symbol('azuos-project-map-flow');

export function setProjectMapFlowContext(ctx: ProjectMapFlowContext): void {
  setContext(CONTEXT_KEY, ctx);
}

export function getProjectMapFlowContext(): ProjectMapFlowContext | undefined {
  return getContext<ProjectMapFlowContext | undefined>(CONTEXT_KEY);
}
