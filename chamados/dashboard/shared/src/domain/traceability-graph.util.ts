import {
  type TraceabilityEdge,
  type TraceabilityGraph,
  type TraceabilityNode,
} from '../schemas/traceability.schema';

export type TraceabilityTicketRelation =
  | 'computer'
  | 'requester'
  | 'assignee'
  | 'watcher'
  | 'department';

export type TraceabilityTaskRelation = 'computer' | 'owner' | 'participant' | 'ticket';

/**
 * MONTA O GRAFO a partir dos fatos já lidos do banco — sem banco, para dar para testar a regra.
 *
 * Os ids dos nós são `<tipo>:<id>`, o que junta sozinho o mesmo item que aparece por dois
 * caminhos (a mesma pessoa responsável por duas máquinas vira um nó só, com duas ligações).
 * Itens sem computador no mapa (chamados, estoque, patrimônio, descartes e tarefas ligados
 * diretamente à pessoa ou ao departamento) saem direto do nó de origem.
 */
export type TraceabilityFacts = {
  computers: {
    id: number;
    label: string;
    sublabel: string | null;
    departmentId: number | null;
    isDisposed?: boolean;
  }[];
  /** Os períodos de cada responsável; `isCurrent` = o de agora. */
  responsibles: { computerId: number; personId: string; isCurrent: boolean }[];
  tickets: {
    id: number;
    computerId: number | null;
    personId?: string | null;
    departmentId?: number | null;
    relation?: TraceabilityTicketRelation;
    protocol: string;
    title: string;
    isOpen: boolean;
  }[];
  parts: {
    partId: number;
    computerId: number | null;
    personId?: string | null;
    departmentId?: number | null;
    name: string;
    quantity: number;
    isPending?: boolean;
  }[];
  inventoryItems?: {
    id: number;
    name: string;
    sublabel: string | null;
    personId?: string | null;
    departmentId?: number | null;
    quantity?: number;
    isPending?: boolean;
  }[];
  disposals?: {
    /** Chave única: `computer:7`, `part:42`, `manual:15`, `ticket-stock:8`, `inventory:9`. */
    key: string;
    label: string;
    sublabel: string | null;
    computerId: number | null;
    personId?: string | null;
    departmentId?: number | null;
    quantity?: number;
    isPending?: boolean;
    /** Registro clicável quando não está na lista de Descarte (ex.: ticketId ou inventoryItemId). */
    recordId?: number | null;
  }[];
  tasks: {
    id: number;
    computerId: number | null;
    personId?: string | null;
    departmentId?: number | null;
    relation?: TraceabilityTaskRelation;
    title: string;
    isOpen: boolean;
  }[];
  /** Verdadeiro quando há mais chamados do que o limite exibido no mapa. */
  hasMoreTickets?: boolean;
  departmentName: (id: number) => string | null;
  person: (id: string) => { name: string; avatarUrl: string | null } | null;
};

type NodeInput = Omit<TraceabilityNode, 'isPast' | 'isPending' | 'avatarUrl' | 'recordId'> &
  Partial<TraceabilityNode>;

type LinkTarget = {
  computerId?: number | null;
  personId?: string | null;
  departmentId?: number | null;
};

const TICKET_RELATION_LABELS: Record<TraceabilityTicketRelation, string> = {
  computer: 'chamado',
  requester: 'solicitou',
  assignee: 'atendeu',
  watcher: 'acompanha',
  department: 'chamado',
};

const TASK_RELATION_LABELS: Record<TraceabilityTaskRelation, string> = {
  computer: 'tarefa',
  owner: 'responsável',
  participant: 'participa',
  ticket: 'tarefa',
};

/** O grafo em montagem: nós e ligações sem repetir, pelo id. */
class GraphBuilder {
  readonly nodes = new Map<string, TraceabilityNode>();
  readonly edges = new Map<string, TraceabilityEdge>();

  node(value: NodeInput): void {
    this.nodes.set(value.id, {
      isPast: false,
      isPending: false,
      avatarUrl: null,
      recordId: null,
      ...value,
    });
  }

  edge(
    source: string,
    target: string,
    label: string | null,
    flags: Partial<TraceabilityEdge> = {},
  ): void {
    const id = `${source}->${target}`;
    this.edges.set(id, { id, source, target, label, isPast: false, isPending: false, ...flags });
  }
}

function ensureDepartment(
  graph: GraphBuilder,
  facts: TraceabilityFacts,
  departmentId: number,
): string {
  const id = `department:${departmentId}`;
  if (!graph.nodes.has(id)) {
    graph.node({
      id,
      kind: 'department',
      label: facts.departmentName(departmentId) ?? `Departamento ${departmentId}`,
      sublabel: null,
    });
  }

  return id;
}

/** A mesma pessoa vira um nó só; é "de antes" só se nenhuma ligação dela for atual. */
function ensurePerson(
  graph: GraphBuilder,
  facts: TraceabilityFacts,
  personId: string,
  isCurrent: boolean,
): string {
  const id = `person:${personId}`;
  const person = facts.person(personId);
  const wasPast = graph.nodes.get(id)?.isPast ?? true;
  graph.node({
    id,
    kind: 'person',
    label: person?.name ?? 'Fora do diretório',
    sublabel: null,
    avatarUrl: person?.avatarUrl ?? null,
    isPast: wasPast && !isCurrent,
  });

  return id;
}

function resolveSource(
  graph: GraphBuilder,
  facts: TraceabilityFacts,
  link: LinkTarget,
): string | null {
  if (link.computerId != null && graph.nodes.has(`computer:${link.computerId}`)) {
    return `computer:${link.computerId}`;
  }
  if (link.personId) return ensurePerson(graph, facts, link.personId, true);
  if (link.departmentId != null) return ensureDepartment(graph, facts, link.departmentId);

  return null;
}

function computerSublabelOf(computer: TraceabilityFacts['computers'][number]): string | null {
  if (!computer.isDisposed) return computer.sublabel;

  return [computer.sublabel, 'Descartada'].filter(Boolean).join(' · ');
}

function addComputers(graph: GraphBuilder, facts: TraceabilityFacts): void {
  for (const computer of facts.computers) {
    const computerId = `computer:${computer.id}`;
    graph.node({
      id: computerId,
      kind: 'computer',
      label: computer.label,
      sublabel: computerSublabelOf(computer),
      recordId: computer.id,
    });
    if (computer.departmentId === null) continue;
    const departmentId = ensureDepartment(graph, facts, computer.departmentId);
    graph.edge(departmentId, computerId, 'departamento');
  }
}

function addResponsibles(graph: GraphBuilder, facts: TraceabilityFacts): void {
  for (const period of facts.responsibles) {
    const personId = ensurePerson(graph, facts, period.personId, period.isCurrent);
    graph.edge(
      personId,
      `computer:${period.computerId}`,
      period.isCurrent ? 'responsável' : 'teve',
      { isPast: !period.isCurrent },
    );
  }
}

function addTickets(graph: GraphBuilder, facts: TraceabilityFacts): void {
  for (const ticket of facts.tickets) {
    const source = resolveSource(graph, facts, ticket);
    if (!source) continue;
    const ticketId = `ticket:${ticket.id}`;
    graph.node({
      id: ticketId,
      kind: 'ticket',
      label: ticket.protocol,
      sublabel: ticket.title,
      isPending: ticket.isOpen,
      recordId: ticket.id,
    });
    const isDirect = !source.startsWith('computer:');
    const label = isDirect ? TICKET_RELATION_LABELS[ticket.relation ?? 'computer'] : 'chamado';
    graph.edge(source, ticketId, label, { isPending: ticket.isOpen });
  }
}

function addParts(graph: GraphBuilder, facts: TraceabilityFacts): void {
  for (const part of facts.parts) {
    const source = resolveSource(graph, facts, part);
    if (!source) continue;
    const partId = `part:${part.partId}`;
    const isPending = Boolean(part.isPending);
    const wasPending = graph.nodes.get(partId)?.isPending ?? false;
    graph.node({
      id: partId,
      kind: 'part',
      label: part.name,
      sublabel: isPending || wasPending ? 'Reservado em chamado' : null,
      isPending: isPending || wasPending,
      recordId: part.partId,
    });
    const label = isPending ? `${part.quantity} un. · reservado` : `${part.quantity} un.`;
    graph.edge(source, partId, label, { isPending });
  }
}

function addInventoryItems(graph: GraphBuilder, facts: TraceabilityFacts): void {
  for (const item of facts.inventoryItems ?? []) {
    const source = resolveSource(graph, facts, item);
    if (!source) continue;
    const itemId = `inventory:${item.id}`;
    const isPending = Boolean(item.isPending);
    const wasPending = graph.nodes.get(itemId)?.isPending ?? false;
    graph.node({
      id: itemId,
      kind: 'inventory',
      label: item.name,
      sublabel: item.sublabel,
      isPending: isPending || wasPending,
      recordId: item.id,
    });
    const label = isPending ? `${item.quantity ?? 1} un. · reservado` : 'patrimônio';
    graph.edge(source, itemId, label, { isPending });
  }
}

function disposalEdgeLabel(disposal: NonNullable<TraceabilityFacts['disposals']>[number]): string {
  if (disposal.isPending) return 'descarte previsto';
  if ((disposal.quantity ?? 1) > 1) return `descarte · ${disposal.quantity} un.`;

  return 'descarte';
}

function addDisposals(graph: GraphBuilder, facts: TraceabilityFacts): void {
  for (const disposal of facts.disposals ?? []) {
    const source = resolveSource(graph, facts, disposal);
    if (!source) continue;
    const disposalId = `disposal:${disposal.key}`;
    const isPending = Boolean(disposal.isPending);
    graph.node({
      id: disposalId,
      kind: 'disposal',
      label: disposal.label,
      sublabel: disposal.sublabel,
      isPending,
      recordId: disposal.recordId ?? null,
    });
    graph.edge(source, disposalId, disposalEdgeLabel(disposal), { isPending });
  }
}

function addTasks(graph: GraphBuilder, facts: TraceabilityFacts): void {
  for (const task of facts.tasks) {
    const source = resolveSource(graph, facts, task);
    if (!source) continue;
    const taskId = `task:${task.id}`;
    graph.node({
      id: taskId,
      kind: 'task',
      label: task.title,
      sublabel: null,
      isPending: task.isOpen,
      recordId: task.id,
    });
    const isDirect = !source.startsWith('computer:');
    const label = isDirect ? TASK_RELATION_LABELS[task.relation ?? 'computer'] : 'tarefa';
    graph.edge(source, taskId, label, { isPending: task.isOpen });
  }
}

export function traceabilityGraph(focusId: string, facts: TraceabilityFacts): TraceabilityGraph {
  const graph = new GraphBuilder();
  addComputers(graph, facts);
  addResponsibles(graph, facts);
  addTickets(graph, facts);
  addParts(graph, facts);
  addInventoryItems(graph, facts);
  addDisposals(graph, facts);
  addTasks(graph, facts);

  return {
    focusId,
    nodes: [...graph.nodes.values()],
    edges: [...graph.edges.values()],
    ...(facts.hasMoreTickets ? { hasMoreTickets: true } : {}),
  };
}
