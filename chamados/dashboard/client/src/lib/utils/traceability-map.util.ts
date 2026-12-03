import {
  type TraceabilityEdge,
  type TraceabilityGraph,
  type TraceabilityNode,
  type TraceabilityNodeKind,
} from '@template/shared/schemas/traceability.schema';
import { type Edge, type Node } from '@xyflow/svelte';

/**
 * O MAPA DE RASTREABILIDADE na tela — layout horizontal equilibrado em tela cheia:
 * - Quando há MÁQUINAS e VÍNCULOS DIRETOS (chamados, estoque, descartes ou tarefas sem máquina no
 *   mapa), o ponto de partida e as pessoas ficam no centro, as máquinas à direita e os grupos de
 *   vínculos diretos à esquerda (em grade compacta, com uma única linha limpa por categoria).
 * - Quando há só máquinas ou só vínculos diretos, o ponto de partida fica à esquerda e as ilhas à
 *   direita, centralizados na vertical.
 *
 * O que está EM ABERTO (chamado aberto, tarefa pendente, item reservado) tem a linha tracejada e
 * animada; o que é DE ANTES (o responsável que já passou a máquina adiante) fica apagado, com a
 * linha pontilhada.
 */
export type TraceabilityItemData = TraceabilityNode & { href: string | null };
export type TraceabilityIslandData = {
  title: string;
  heading?: string;
  count?: number;
  category?: TraceabilityFilterKey;
  side?: 'left' | 'right';
};

export type TraceabilityMapNode =
  Node<TraceabilityIslandData, 'island'> | Node<TraceabilityItemData, 'item'>;

/** Os três formatos de visualização da Rastreabilidade: lista (tabela), cards e mapa. */
export const TRACEABILITY_VIEW_MODES = ['table', 'cards', 'map'] as const;
export type TraceabilityViewMode = (typeof TRACEABILITY_VIEW_MODES)[number];

/** Um item vinculado projetado para as visões Lista e Cards da Rastreabilidade. */
export type TraceabilityListItem = {
  id: string;
  kind: TraceabilityNodeKind;
  kindLabel: string;
  category: TraceabilityFilterKey | null;
  label: string;
  sublabel: string | null;
  /** Itens diretamente ligados a este (ex.: computador, pessoa ou departamento). */
  connectedTo: string[];
  /** Rótulos das ligações (ex.: "chamado", "responsável", "2 un.", "teve"). */
  relations: string[];
  /** Total de ligações únicas no grafo para este item. */
  linkCount: number;
  isPending: boolean;
  isPast: boolean;
  avatarUrl: string | null;
  personId: string | null;
  href: string | null;
};

/** Um filho exibido sob uma linha colapsável da tabela de rastreabilidade. */
export type TraceabilityTreeChild = {
  /** Chave única na árvore (`${parentId}->${item.id}`): um item ligado a 2 máquinas aparece em ambas. */
  key: string;
  item: TraceabilityListItem;
  /** Rótulo da ligação direta entre o pai e este filho (ex.: "chamado", "responsável", "2 un."). */
  relationLabel: string | null;
  isPastEdge: boolean;
  isPendingEdge: boolean;
};

/** Uma linha de topo da tabela colapsável da Rastreabilidade: máquina ou grupo de vínculos diretos. */
export type TraceabilityTreeRow = {
  id: string;
  rowKind: 'item' | 'group';
  item: TraceabilityListItem | null;
  label: string;
  sublabel: string | null;
  kind: TraceabilityNodeKind;
  kindLabel: string;
  relationLabel: string | null;
  isPending: boolean;
  isPast: boolean;
  children: TraceabilityTreeChild[];
};

export type TraceabilityMap = { nodes: TraceabilityMapNode[]; edges: Edge[] };

/* O rótulo da linha ("chamado", "2 un.") é um chip no padrão: pílula com o fio de 1px, no fundo
   do card, em cinza de apoio — solto, ele parecia texto perdido no meio do mapa. */
export const EDGE_LABEL_STYLE =
  'border: 1px solid var(--border); border-radius: var(--shape-chip); background: var(--card); color: var(--muted-foreground); padding: 1px 8px; font-size: 11px; font-weight: 500;';

const PAD = 20;
const GROUP_HEADING_HEIGHT = 36;
const GAP = 14;
const COLUMN_GAP = 64;
const WING_GAP = 140;
const ITEM = { width: 260, height: 60 };
const ROW = ITEM.height + GAP;
const ISLAND_LEFT = ITEM.width + WING_GAP;
const ISLAND_GAP = 28;

/** A ordem da coluna âncora e do conteúdo dentro das ilhas. */
const SIDE_ORDER: TraceabilityNodeKind[] = ['department', 'person'];
const WORK_ORDER: TraceabilityNodeKind[] = ['ticket', 'task', 'part', 'inventory', 'disposal'];

/** As categorias do filtro rápido no mapa de rastreabilidade. */
export const TRACEABILITY_FILTER_KEYS = ['computer', 'ticket', 'stock', 'disposal', 'task'] as const;
export type TraceabilityFilterKey = (typeof TRACEABILITY_FILTER_KEYS)[number];

type DirectGroupSpec = {
  key: Exclude<TraceabilityFilterKey, 'computer'>;
  label: string;
  singular: string;
  plural: string;
  kinds: readonly TraceabilityNodeKind[];
};

const DIRECT_GROUPS: readonly DirectGroupSpec[] = [
  { key: 'ticket', label: 'Chamados', singular: 'chamado', plural: 'chamados', kinds: ['ticket'] },
  {
    key: 'stock',
    label: 'Estoque',
    singular: 'item',
    plural: 'itens',
    kinds: ['part', 'inventory'],
  },
  {
    key: 'disposal',
    label: 'Descarte',
    singular: 'descarte',
    plural: 'descartes',
    kinds: ['disposal'],
  },
  { key: 'task', label: 'Tarefas', singular: 'tarefa', plural: 'tarefas', kinds: ['task'] },
];

const DIRECT_RELATION_HINTS: ReadonlySet<string> = new Set([
  'solicitou',
  'atendeu',
  'acompanha',
  'responsável',
  'participa',
  'patrimônio',
  'descarte',
  'descarte previsto',
]);

/**
 * O QUE ABRE NUM DIÁLOGO sobre o mapa (como no Paralegal): o endereço guarda o registro aberto
 * (`?focus=computer&id=4&ticket=52`), o link abre direto nele, e o voltar do navegador o fecha.
 */
export const TRACEABILITY_OPEN_KINDS = [
  'computer',
  'ticket',
  'task',
  'part',
  'inventory',
] as const;
export type TraceabilityOpenKind = (typeof TRACEABILITY_OPEN_KINDS)[number];

export type TraceabilityOpenRecord =
  | { kind: TraceabilityOpenKind; id: number }
  | { kind: 'disposal'; key: string };

const DISPOSAL_ENTRY_KEY_PATTERN = /^(computer|part|manual):\d+$/;

const isOpenKind = (kind: string): kind is TraceabilityOpenKind =>
  (TRACEABILITY_OPEN_KINDS as readonly string[]).includes(kind);

/** A categoria de filtro de cada tipo de nó; pessoa e departamento são âncoras (nulo). */
export function traceabilityCategoryOf(kind: TraceabilityNodeKind): TraceabilityFilterKey | null {
  if (kind === 'person' || kind === 'department') return null;
  if (kind === 'part' || kind === 'inventory') return 'stock';

  return kind;
}

/** Quantos itens de cada categoria existem no mapa (para os chips de filtro). */
export function traceabilityCategoryCounts(
  graph: TraceabilityGraph,
): Record<TraceabilityFilterKey, number> {
  const counts: Record<TraceabilityFilterKey, number> = {
    computer: 0,
    ticket: 0,
    stock: 0,
    disposal: 0,
    task: 0,
  };
  for (const node of graph.nodes) {
    const category = traceabilityCategoryOf(node.kind);
    if (category) counts[category] += 1;
  }

  return counts;
}

const SUMMARY_NOUNS: Record<TraceabilityFilterKey, [string, string]> = {
  computer: ['máquina', 'máquinas'],
  ticket: ['chamado', 'chamados'],
  stock: ['item de estoque', 'itens de estoque'],
  disposal: ['descarte', 'descartes'],
  task: ['tarefa', 'tarefas'],
};

/** Resumo curto exibido na pílula inferior do canvas da Rastreabilidade. */
export function traceabilitySummaryText(graph: TraceabilityGraph): string {
  const counts = traceabilityCategoryCounts(graph);

  return TRACEABILITY_FILTER_KEYS.filter((key) => counts[key] > 0)
    .map((key) => {
      const total = counts[key];
      const [singular, plural] = SUMMARY_NOUNS[key];
      return `${total} ${total === 1 ? singular : plural}`;
    })
    .join(' · ');
}

function addEdgeSources(
  edges: readonly TraceabilityEdge[],
  kept: Set<string>,
  matchesSource: (source: string) => boolean,
): void {
  for (const edge of edges) {
    if (matchesSource(edge.source) && kept.has(edge.target)) kept.add(edge.source);
  }
}

/**
 * Recorta o grafo pelas categorias marcadas, mantendo sempre o ponto de partida e os computadores
 * que ligam um item filtrado (para nenhuma caixa ficar solta). Sem categoria marcada, devolve tudo.
 */
export function filterTraceabilityGraph(
  graph: TraceabilityGraph,
  selected: readonly TraceabilityFilterKey[],
): TraceabilityGraph {
  if (selected.length === 0) return graph;
  const wanted = new Set(selected);
  const kept = new Set(
    graph.nodes
      .filter((node) => {
        const category = traceabilityCategoryOf(node.kind);
        return category !== null && wanted.has(category);
      })
      .map((node) => node.id),
  );
  if (kept.size === 0) return { focusId: graph.focusId, nodes: [], edges: [] };

  /* Mantém os computadores que servem de ponte e as pessoas/departamentos ligados ao que sobrou. */
  addEdgeSources(graph.edges, kept, (source) => source.startsWith('computer:'));
  addEdgeSources(graph.edges, kept, isSideKind);
  if (graph.nodes.some((node) => node.id === graph.focusId)) kept.add(graph.focusId);

  return {
    focusId: graph.focusId,
    nodes: graph.nodes.filter((node) => kept.has(node.id)),
    edges: graph.edges.filter((edge) => kept.has(edge.source) && kept.has(edge.target)),
  };
}

/** O registro aberto no endereço, se houver. */
export function openRecordOf(params: URLSearchParams): TraceabilityOpenRecord | null {
  for (const kind of TRACEABILITY_OPEN_KINDS) {
    const id = Number(params.get(kind));
    if (Number.isInteger(id) && id > 0) return { kind, id };
  }
  const disposal = params.get('disposal');
  if (disposal && DISPOSAL_ENTRY_KEY_PATTERN.test(disposal)) {
    return { kind: 'disposal', key: disposal };
  }

  return null;
}

/** O texto do endereço (sem o "?") a partir dos campos. */
export function searchOf(values: Record<string, string>): string {
  return new URLSearchParams(values).toString();
}

/** O endereço sem o registro aberto — o mapa por baixo do diálogo. */
export function withoutOpenRecord(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const kind of TRACEABILITY_OPEN_KINDS) next.delete(kind);
  next.delete('disposal');

  return next;
}

function disposalHref(node: TraceabilityNode, params: URLSearchParams): string | null {
  const key = node.id.slice('disposal:'.length);
  const next = withoutOpenRecord(params);
  if (DISPOSAL_ENTRY_KEY_PATTERN.test(key)) {
    next.set('disposal', key);
    return `?${next}`;
  }
  if (key.startsWith('ticket-stock:') && node.recordId !== null) {
    next.set('ticket', String(node.recordId));
    return `?${next}`;
  }
  if (key.startsWith('inventory:') && node.recordId !== null) {
    next.set('inventory', String(node.recordId));
    return `?${next}`;
  }

  return null;
}

/**
 * Onde a caixa leva — sempre de volta à Rastreabilidade: a pessoa e o departamento viram o novo
 * ponto de partida; o computador, o chamado, a tarefa, a peça, o patrimônio e o descarte abrem no
 * diálogo sobre o mapa.
 */
export function traceabilityHref(
  node: TraceabilityNode,
  params: URLSearchParams = new URLSearchParams(),
): string | null {
  const [, key = ''] = node.id.split(':');
  if (node.kind === 'person' || node.kind === 'department') {
    return `?${new URLSearchParams({ focus: node.kind, id: key })}`;
  }
  if (node.kind === 'disposal') return disposalHref(node, params);
  if (!isOpenKind(node.kind) || node.recordId === null) return null;
  const next = withoutOpenRecord(params);
  next.set(node.kind, String(node.recordId));

  return `?${next}`;
}

const isSideKind = (nodeId: string) =>
  nodeId.startsWith('department:') || nodeId.startsWith('person:');

function edgeStyleOf(flags: { isPending: boolean; isPast: boolean }): string {
  if (flags.isPending) return 'stroke: var(--primary); stroke-width: 2; stroke-dasharray: 6 4;';
  if (flags.isPast) {
    return 'stroke: var(--muted-foreground); stroke-width: 1.5; stroke-dasharray: 2 4; opacity: 0.6;';
  }

  return 'stroke: var(--muted-foreground); stroke-width: 1.5;';
}

function edgeOf(edge: TraceabilityEdge): Edge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: 'right',
    targetHandle: 'left',
    /* Do departamento e da pessoa a linha é CURVA; dentro da ilha do computador, em degrau. */
    type: isSideKind(edge.source) ? 'default' : 'smoothstep',
    label: edge.label ?? undefined,
    labelStyle: EDGE_LABEL_STYLE,
    animated: edge.isPending,
    selectable: false,
    focusable: false,
    style: edgeStyleOf(edge),
  };
}

const byOrder = (order: TraceabilityNodeKind[]) => (a: TraceabilityNode, b: TraceabilityNode) =>
  order.indexOf(a.kind) - order.indexOf(b.kind) || a.label.localeCompare(b.label, 'pt-BR');

function itemNode(
  node: TraceabilityNode,
  position: { x: number; y: number },
  params: URLSearchParams,
  parentId?: string,
): TraceabilityMapNode {
  return {
    id: node.id,
    type: 'item',
    position,
    ...ITEM,
    draggable: false,
    data: { ...node, href: traceabilityHref(node, params) },
    ...(parentId ? { parentId, extent: 'parent' as const } : {}),
  };
}

/** O que saiu da máquina (chamado, peça, descarte, tarefa), ainda não colocado em outra ilha. */
function workOf(
  computerId: string,
  graph: TraceabilityGraph,
  placed: ReadonlySet<string>,
): TraceabilityNode[] {
  const targets = new Set(
    graph.edges.filter((edge) => edge.source === computerId).map((edge) => edge.target),
  );

  return graph.nodes
    .filter(
      (node) => targets.has(node.id) && WORK_ORDER.includes(node.kind) && !placed.has(node.id),
    )
    .sort(byOrder(WORK_ORDER));
}

function gridColumnsFor(count: number): number {
  if (count <= 2) return 1;
  if (count <= 8) return 2;

  return 3;
}

function workColumnsFor(count: number): number {
  return count > 6 ? 2 : 1;
}

function capitalize(text: string): string {
  return text ? `${text[0]!.toUpperCase()}${text.slice(1)}` : text;
}

function enrichDirectSublabel(node: TraceabilityNode, edgeLabel: string | null): TraceabilityNode {
  if (!edgeLabel) return node;
  const shouldInclude = DIRECT_RELATION_HINTS.has(edgeLabel) || edgeLabel.includes('un.');
  if (!shouldInclude) return node;
  const prefix = capitalize(edgeLabel);
  if (node.sublabel?.toLowerCase().startsWith(edgeLabel.toLowerCase())) return node;

  return {
    ...node,
    sublabel: node.sublabel ? `${prefix} · ${node.sublabel}` : prefix,
  };
}

type LayoutChunk = { nodes: TraceabilityMapNode[]; height: number };

function buildComputerChunk(
  graph: TraceabilityGraph,
  placed: Set<string>,
  params: URLSearchParams,
): LayoutChunk {
  const nodes: TraceabilityMapNode[] = [];
  let top = 0;
  for (const computer of graph.nodes.filter((node) => node.kind === 'computer')) {
    const work = workOf(computer.id, graph, placed);
    const workCols = work.length ? workColumnsFor(work.length) : 0;
    const rows = work.length ? Math.ceil(work.length / workCols) : 1;
    const height = rows * ROW - GAP + PAD * 2;
    const width = workCols
      ? PAD + ITEM.width + COLUMN_GAP + workCols * ITEM.width + (workCols - 1) * GAP + PAD
      : PAD + ITEM.width + PAD;
    const islandId = `island:${computer.id}`;
    nodes.push({
      id: islandId,
      type: 'island',
      position: { x: ISLAND_LEFT, y: top },
      width,
      height,
      draggable: false,
      data: { title: computer.label },
      selectable: false,
    });
    nodes.push(
      itemNode(computer, { x: PAD, y: Math.round((height - ITEM.height) / 2) }, params, islandId),
    );
    placed.add(computer.id);
    work.forEach((node, index) => {
      const col = index % workCols;
      const row = Math.floor(index / workCols);
      nodes.push(
        itemNode(
          node,
          { x: PAD + ITEM.width + COLUMN_GAP + col * (ITEM.width + GAP), y: PAD + row * ROW },
          params,
          islandId,
        ),
      );
      placed.add(node.id);
    });
    top += height + ISLAND_GAP;
  }

  return { nodes, height: top > 0 ? top - ISLAND_GAP : 0 };
}

type DirectResult = {
  chunk: LayoutChunk;
  edges: Edge[];
  directItemIds: Set<string>;
};

function directIslandEdgesFor(
  islandId: string,
  group: DirectGroupSpec,
  items: readonly TraceabilityNode[],
  graph: TraceabilityGraph,
  side: 'left' | 'right',
): Edge[] {
  const itemIds = new Set(items.map((item) => item.id));
  const bySource = new Map<string, { count: number; isPending: boolean; isPast: boolean }>();
  for (const edge of graph.edges) {
    if (!itemIds.has(edge.target) || !isSideKind(edge.source)) continue;
    const current = bySource.get(edge.source) ?? { count: 0, isPending: false, isPast: true };
    current.count += 1;
    current.isPending = current.isPending || edge.isPending;
    current.isPast = current.isPast && edge.isPast;
    bySource.set(edge.source, current);
  }

  return [...bySource.entries()].map(([source, summary]) => ({
    id: `${source}->${islandId}`,
    source,
    target: islandId,
    sourceHandle: side === 'left' ? 'left' : 'right',
    targetHandle: side === 'left' ? 'right' : 'left',
    type: 'default',
    label: `${summary.count} ${summary.count === 1 ? group.singular : group.plural}`,
    labelStyle: EDGE_LABEL_STYLE,
    animated: summary.isPending,
    selectable: false,
    focusable: false,
    style: edgeStyleOf(summary),
  }));
}

function buildDirectIslands(
  graph: TraceabilityGraph,
  placed: Set<string>,
  params: URLSearchParams,
  side: 'left' | 'right',
): DirectResult {
  const remaining = graph.nodes.filter(
    (node) => WORK_ORDER.includes(node.kind) && !placed.has(node.id),
  );
  const directItemIds = new Set<string>();
  const nodes: TraceabilityMapNode[] = [];
  const edges: Edge[] = [];
  if (!remaining.length) return { chunk: { nodes, height: 0 }, edges, directItemIds };

  const edgeLabelByTarget = new Map<string, string | null>();
  for (const edge of graph.edges) {
    if (isSideKind(edge.source)) edgeLabelByTarget.set(edge.target, edge.label);
  }

  let top = 0;
  for (const group of DIRECT_GROUPS) {
    const items = remaining
      .filter((node) => group.kinds.includes(node.kind))
      .sort(byOrder(WORK_ORDER));
    if (!items.length) continue;

    const cols = gridColumnsFor(items.length);
    const rows = Math.ceil(items.length / cols);
    const width = PAD + cols * ITEM.width + (cols - 1) * GAP + PAD;
    const height = GROUP_HEADING_HEIGHT + rows * ROW - GAP + PAD * 2;
    const islandId = `island:direct:${group.key}`;
    const x = side === 'left' ? -(width + WING_GAP) : ISLAND_LEFT;
    nodes.push({
      id: islandId,
      type: 'island',
      position: { x, y: top },
      width,
      height,
      draggable: false,
      data: {
        title: `${group.label} (${items.length})`,
        heading: group.label,
        count: items.length,
        category: group.key,
        side,
      },
      selectable: false,
    });
    items.forEach((node, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const enriched = enrichDirectSublabel(node, edgeLabelByTarget.get(node.id) ?? null);
      nodes.push(
        itemNode(
          enriched,
          { x: PAD + col * (ITEM.width + GAP), y: PAD + GROUP_HEADING_HEIGHT + row * ROW },
          params,
          islandId,
        ),
      );
      placed.add(node.id);
      directItemIds.add(node.id);
    });
    edges.push(...directIslandEdgesFor(islandId, group, items, graph, side));
    top += height + ISLAND_GAP;
  }

  return { chunk: { nodes, height: top > 0 ? top - ISLAND_GAP : 0 }, edges, directItemIds };
}

function shiftRootY(nodes: TraceabilityMapNode[], offsetY: number): TraceabilityMapNode[] {
  if (offsetY === 0) return nodes;

  return nodes.map((node) =>
    node.parentId
      ? node
      : { ...node, position: { x: node.position.x, y: node.position.y + offsetY } },
  );
}

/**
 * Monta o mapa equilibrado em tela cheia: centro com pessoas/departamento, máquinas à direita e
 * grupos de vínculos diretos à esquerda (ou à direita, quando não há máquinas).
 */
export function buildTraceabilityMap(
  graph: TraceabilityGraph,
  params: URLSearchParams = new URLSearchParams(),
): TraceabilityMap {
  const placed = new Set<string>();
  const sideNodes = graph.nodes
    .filter((node) => SIDE_ORDER.includes(node.kind))
    .sort(byOrder(SIDE_ORDER));
  const sideItems = sideNodes.map((node, index) => {
    placed.add(node.id);
    return itemNode(node, { x: 0, y: index * ROW }, params);
  });
  const sideHeight = sideItems.length > 0 ? sideItems.length * ROW - GAP : 0;

  const computers = buildComputerChunk(graph, placed, params);
  const directSide: 'left' | 'right' = computers.nodes.length > 0 ? 'left' : 'right';
  const direct = buildDirectIslands(graph, placed, params, directSide);

  const totalHeight = Math.max(sideHeight, computers.height, direct.chunk.height);
  const centerY = (height: number) => Math.max(0, Math.round((totalHeight - height) / 2));

  const nodes = [
    ...shiftRootY(sideItems, centerY(sideHeight)),
    ...shiftRootY(computers.nodes, centerY(computers.height)),
    ...shiftRootY(direct.chunk.nodes, centerY(direct.chunk.height)),
  ];

  const regularEdges = graph.edges
    .filter(
      (edge) =>
        placed.has(edge.source) &&
        placed.has(edge.target) &&
        !(isSideKind(edge.source) && direct.directItemIds.has(edge.target)),
    )
    .map(edgeOf);

  return {
    nodes,
    edges: [...regularEdges, ...direct.edges],
  };
}

export const TRACEABILITY_KIND_LABELS: Record<TraceabilityNodeKind, string> = {
  computer: 'Computador',
  person: 'Pessoa',
  department: 'Departamento',
  ticket: 'Chamado',
  part: 'Peça',
  inventory: 'Patrimônio',
  disposal: 'Descarte',
  task: 'Tarefa',
};

const LIST_KIND_ORDER: readonly TraceabilityNodeKind[] = [
  'computer',
  'person',
  'department',
  'ticket',
  'task',
  'part',
  'inventory',
  'disposal',
];

type NodeConnectionSummary = {
  connectedTo: string[];
  relations: string[];
  linkCount: number;
};

function pushUnique(list: string[], value: string | null | undefined): void {
  const clean = value?.trim();
  if (!clean || list.includes(clean)) return;
  list.push(clean);
}

function connectionsOf(
  node: TraceabilityNode,
  graph: TraceabilityGraph,
  nodeById: ReadonlyMap<string, TraceabilityNode>,
): NodeConnectionSummary {
  const peerNames: string[] = [];
  const focusNames: string[] = [];
  const relations: string[] = [];
  const neighbors = new Set<string>();

  for (const edge of graph.edges) {
    if (edge.source !== node.id && edge.target !== node.id) continue;
    const otherId = edge.source === node.id ? edge.target : edge.source;
    const other = nodeById.get(otherId);
    if (!other) continue;
    neighbors.add(otherId);
    pushUnique(relations, edge.label);
    pushUnique(otherId === graph.focusId ? focusNames : peerNames, other.label);
  }

  return {
    connectedTo: peerNames.length > 0 ? peerNames : focusNames,
    relations,
    linkCount: neighbors.size,
  };
}

function matchesSelectedCategories(
  node: TraceabilityNode,
  wanted: ReadonlySet<TraceabilityFilterKey>,
): boolean {
  if (wanted.size === 0) return true;
  const category = traceabilityCategoryOf(node.kind);

  return category !== null && wanted.has(category);
}

function compareListItems(a: TraceabilityListItem, b: TraceabilityListItem): number {
  const kindDiff = LIST_KIND_ORDER.indexOf(a.kind) - LIST_KIND_ORDER.indexOf(b.kind);
  if (kindDiff !== 0) return kindDiff;

  const pendingDiff = Number(b.isPending) - Number(a.isPending);
  if (pendingDiff !== 0) return pendingDiff;

  const pastDiff = Number(a.isPast) - Number(b.isPast);
  if (pastDiff !== 0) return pastDiff;

  return a.label.localeCompare(b.label, 'pt-BR');
}

function toListItem(
  node: TraceabilityNode,
  graph: TraceabilityGraph,
  nodeById: ReadonlyMap<string, TraceabilityNode>,
  params: URLSearchParams,
): TraceabilityListItem {
  const connection = connectionsOf(node, graph, nodeById);

  return {
    id: node.id,
    kind: node.kind,
    kindLabel: TRACEABILITY_KIND_LABELS[node.kind],
    category: traceabilityCategoryOf(node.kind),
    label: node.label,
    sublabel: node.sublabel,
    connectedTo: connection.connectedTo,
    relations: connection.relations,
    linkCount: connection.linkCount,
    isPending: node.isPending,
    isPast: node.isPast,
    avatarUrl: node.avatarUrl,
    personId: node.kind === 'person' ? node.id.slice('person:'.length) : null,
    href: traceabilityHref(node, params),
  };
}

/**
 * Projeta o grafo em uma lista ordenada de itens vinculados para os modos Lista e Cards.
 *
 * O ponto de partida (`focusId`) não entra como linha porque já está selecionado na barra; quando
 * há categorias filtradas nos chips, entram apenas os itens das categorias marcadas (mantendo na
 * coluna de vínculo a referência à máquina ou pessoa a que estão ligados).
 */
export function buildTraceabilityItems(
  graph: TraceabilityGraph,
  params: URLSearchParams = new URLSearchParams(),
  selectedFilters: readonly TraceabilityFilterKey[] = [],
): TraceabilityListItem[] {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const wanted = new Set(selectedFilters);

  return graph.nodes
    .filter((node) => node.id !== graph.focusId && matchesSelectedCategories(node, wanted))
    .map((node) => toListItem(node, graph, nodeById, params))
    .sort(compareListItems);
}

const TREE_CHILD_KIND_ORDER: readonly TraceabilityNodeKind[] = [
  'department',
  'person',
  'ticket',
  'task',
  'part',
  'inventory',
  'disposal',
  'computer',
];

type TreeGroupSpec = {
  key: Exclude<TraceabilityFilterKey, 'computer'>;
  directLabel: string;
  computerLabel: string;
  kind: TraceabilityNodeKind;
  kindLabel: string;
  kinds: readonly TraceabilityNodeKind[];
};

const TREE_WORK_GROUPS: readonly TreeGroupSpec[] = [
  {
    key: 'ticket',
    directLabel: 'Chamados diretos',
    computerLabel: 'Chamados',
    kind: 'ticket',
    kindLabel: 'Chamado',
    kinds: ['ticket'],
  },
  {
    key: 'task',
    directLabel: 'Tarefas diretas',
    computerLabel: 'Tarefas',
    kind: 'task',
    kindLabel: 'Tarefa',
    kinds: ['task'],
  },
  {
    key: 'stock',
    directLabel: 'Estoque direto',
    computerLabel: 'Estoque',
    kind: 'part',
    kindLabel: 'Estoque',
    kinds: ['part', 'inventory'],
  },
  {
    key: 'disposal',
    directLabel: 'Descarte direto',
    computerLabel: 'Descarte',
    kind: 'disposal',
    kindLabel: 'Descarte',
    kinds: ['disposal'],
  },
];

function compareTreeChildren(a: TraceabilityTreeChild, b: TraceabilityTreeChild): number {
  const kindDiff =
    TREE_CHILD_KIND_ORDER.indexOf(a.item.kind) - TREE_CHILD_KIND_ORDER.indexOf(b.item.kind);
  if (kindDiff !== 0) return kindDiff;

  const pendingDiff =
    Number(b.item.isPending || b.isPendingEdge) - Number(a.item.isPending || a.isPendingEdge);
  if (pendingDiff !== 0) return pendingDiff;

  const pastDiff = Number(a.item.isPast || a.isPastEdge) - Number(b.item.isPast || b.isPastEdge);
  if (pastDiff !== 0) return pastDiff;

  return a.item.label.localeCompare(b.item.label, 'pt-BR');
}

function compareComputerRows(a: TraceabilityTreeRow, b: TraceabilityTreeRow): number {
  const pendingDiff = Number(b.isPending) - Number(a.isPending);
  if (pendingDiff !== 0) return pendingDiff;

  const pastDiff = Number(a.isPast) - Number(b.isPast);
  if (pastDiff !== 0) return pastDiff;

  return a.label.localeCompare(b.label, 'pt-BR');
}

function edgeBetween(
  edges: readonly TraceabilityEdge[],
  leftId: string,
  rightId: string,
): TraceabilityEdge | null {
  return (
    edges.find(
      (edge) =>
        (edge.source === leftId && edge.target === rightId) ||
        (edge.source === rightId && edge.target === leftId),
    ) ?? null
  );
}

function childOf(
  parentId: string,
  item: TraceabilityListItem,
  edge: TraceabilityEdge | null,
): TraceabilityTreeChild {
  return {
    key: `${parentId}->${item.id}`,
    item,
    relationLabel: edge?.label ?? item.relations[0] ?? null,
    isPastEdge: Boolean(edge?.isPast),
    isPendingEdge: Boolean(edge?.isPending),
  };
}

function isChildPending(child: TraceabilityTreeChild): boolean {
  return child.item.isPending || child.isPendingEdge;
}

function matchesTreeChildFilter(
  item: TraceabilityListItem,
  wanted: ReadonlySet<TraceabilityFilterKey>,
): boolean {
  if (wanted.size === 0) return true;

  return item.category !== null && wanted.has(item.category);
}

function peerIdOf(edge: TraceabilityEdge, nodeId: string): string | null {
  if (edge.source === nodeId) return edge.target;
  if (edge.target === nodeId) return edge.source;

  return null;
}

function childrenOfComputer(
  computerId: string,
  filtered: TraceabilityGraph,
  itemById: ReadonlyMap<string, TraceabilityListItem>,
  wanted: ReadonlySet<TraceabilityFilterKey>,
): TraceabilityTreeChild[] {
  const seen = new Set<string>();
  const children: TraceabilityTreeChild[] = [];

  for (const edge of filtered.edges) {
    const otherId = peerIdOf(edge, computerId);
    if (!otherId || otherId === filtered.focusId || seen.has(otherId)) continue;
    const otherItem = itemById.get(otherId);
    if (!otherItem || !matchesTreeChildFilter(otherItem, wanted)) continue;

    seen.add(otherId);
    children.push(childOf(computerId, otherItem, edge));
  }

  return children.sort(compareTreeChildren);
}

function shouldSkipFilteredComputer(
  wanted: ReadonlySet<TraceabilityFilterKey>,
  childCount: number,
): boolean {
  return wanted.size > 0 && !wanted.has('computer') && childCount === 0;
}

function buildComputerTreeRow(
  node: TraceabilityNode,
  filtered: TraceabilityGraph,
  itemById: ReadonlyMap<string, TraceabilityListItem>,
  wanted: ReadonlySet<TraceabilityFilterKey>,
  placedChildIds: Set<string>,
): TraceabilityTreeRow | null {
  const item = itemById.get(node.id);
  if (!item) return null;

  const children = childrenOfComputer(node.id, filtered, itemById, wanted);
  for (const child of children) placedChildIds.add(child.item.id);
  if (shouldSkipFilteredComputer(wanted, children.length)) return null;

  const focusEdge = edgeBetween(filtered.edges, filtered.focusId, node.id);

  return {
    id: node.id,
    rowKind: 'item',
    item,
    label: item.label,
    sublabel: item.sublabel,
    kind: 'computer',
    kindLabel: item.kindLabel,
    relationLabel: focusEdge?.label ?? item.relations[0] ?? null,
    isPending: item.isPending || children.some(isChildPending),
    isPast: item.isPast || Boolean(focusEdge?.isPast),
    children,
  };
}

function buildComputerTreeRows(
  filtered: TraceabilityGraph,
  itemById: ReadonlyMap<string, TraceabilityListItem>,
  wanted: ReadonlySet<TraceabilityFilterKey>,
  placedChildIds: Set<string>,
): TraceabilityTreeRow[] {
  const rows: TraceabilityTreeRow[] = [];

  for (const node of filtered.nodes) {
    if (node.kind !== 'computer' || node.id === filtered.focusId) continue;
    const row = buildComputerTreeRow(node, filtered, itemById, wanted, placedChildIds);
    if (row) rows.push(row);
  }

  return rows.sort(compareComputerRows);
}

function buildGroupRow(
  id: string,
  label: string,
  sublabel: string,
  kind: TraceabilityNodeKind,
  kindLabel: string,
  relationLabel: string,
  children: TraceabilityTreeChild[],
): TraceabilityTreeRow {
  return {
    id,
    rowKind: 'group',
    item: null,
    label,
    sublabel,
    kind,
    kindLabel,
    relationLabel,
    isPending: children.some((child) => child.item.isPending || child.isPendingEdge),
    isPast: children.length > 0 && children.every((child) => child.item.isPast || child.isPastEdge),
    children,
  };
}

function anchorGroupMeta(children: readonly TraceabilityTreeChild[]): {
  label: string;
  kind: TraceabilityNodeKind;
  kindLabel: string;
} {
  const hasPerson = children.some((child) => child.item.kind === 'person');
  const hasDepartment = children.some((child) => child.item.kind === 'department');
  if (hasPerson && hasDepartment) {
    return { label: 'Departamento e responsáveis', kind: 'person', kindLabel: 'Vínculo' };
  }
  if (hasDepartment) {
    return { label: 'Departamento', kind: 'department', kindLabel: 'Departamento' };
  }

  return { label: 'Responsáveis', kind: 'person', kindLabel: 'Pessoa' };
}

function buildAnchorGroupRow(
  remaining: readonly TraceabilityNode[],
  filtered: TraceabilityGraph,
  itemById: ReadonlyMap<string, TraceabilityListItem>,
  sublabel: string,
): TraceabilityTreeRow | null {
  const anchorNodes = remaining.filter(
    (node) => node.kind === 'department' || node.kind === 'person',
  );
  if (anchorNodes.length === 0) return null;

  const groupId = 'group:anchors';
  const children = anchorNodes
    .map((node) => {
      const item = itemById.get(node.id);
      if (!item) return null;
      return childOf(groupId, item, edgeBetween(filtered.edges, filtered.focusId, node.id));
    })
    .filter((child): child is TraceabilityTreeChild => child !== null)
    .sort(compareTreeChildren);
  if (children.length === 0) return null;

  const meta = anchorGroupMeta(children);

  return buildGroupRow(groupId, meta.label, sublabel, meta.kind, meta.kindLabel, 'vínculo direto', children);
}

function buildWorkGroupRows(
  remaining: readonly TraceabilityNode[],
  filtered: TraceabilityGraph,
  itemById: ReadonlyMap<string, TraceabilityListItem>,
  isComputerFocus: boolean,
  hasComputers: boolean,
): TraceabilityTreeRow[] {
  const rows: TraceabilityTreeRow[] = [];
  const sublabel = isComputerFocus
    ? 'Ligados a esta máquina'
    : hasComputers
      ? 'Sem computador vinculado'
      : 'Ligados ao ponto de partida';

  for (const spec of TREE_WORK_GROUPS) {
    const nodes = remaining.filter((node) => spec.kinds.includes(node.kind));
    if (nodes.length === 0) continue;

    const groupId = `group:direct:${spec.key}`;
    const children = nodes
      .map((node) => {
        const item = itemById.get(node.id);
        if (!item) return null;
        return childOf(groupId, item, edgeBetween(filtered.edges, filtered.focusId, node.id));
      })
      .filter((child): child is TraceabilityTreeChild => child !== null)
      .sort(compareTreeChildren);
    if (children.length === 0) continue;

    rows.push(
      buildGroupRow(
        groupId,
        isComputerFocus ? spec.computerLabel : spec.directLabel,
        sublabel,
        spec.kind,
        spec.kindLabel,
        isComputerFocus ? 'máquina' : 'vínculo direto',
        children,
      ),
    );
  }

  return rows;
}

/**
 * Projeta o grafo em uma árvore colapsável para o modo Lista da Rastreabilidade, espelhando o
 * agrupamento do Mapa:
 * - Foco em departamento ou pessoa: cada computador é uma linha colapsável com seus responsáveis,
 *   departamento, chamados, tarefas, estoque e descartes; vínculos diretos sem computador entram
 *   em grupos colapsáveis por categoria (ex.: "Chamados diretos").
 * - Foco em computador: linhas colapsáveis por grupo ("Departamento e responsáveis", "Chamados",
 *   "Tarefas", "Estoque" e "Descarte").
 */
export function buildTraceabilityTree(
  graph: TraceabilityGraph,
  params: URLSearchParams = new URLSearchParams(),
  selectedFilters: readonly TraceabilityFilterKey[] = [],
): TraceabilityTreeRow[] {
  const filtered = filterTraceabilityGraph(graph, selectedFilters);
  if (filtered.nodes.length === 0) return [];

  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const itemById = new Map(
    filtered.nodes
      .filter((node) => node.id !== filtered.focusId)
      .map((node) => [node.id, toListItem(node, graph, nodeById, params)]),
  );
  const wanted = new Set(selectedFilters);
  const isComputerFocus = filtered.focusId.startsWith('computer:');
  const placedChildIds = new Set<string>();

  const computerRows = isComputerFocus
    ? []
    : buildComputerTreeRows(filtered, itemById, wanted, placedChildIds);

  const remaining = filtered.nodes.filter((node) => {
    if (node.id === filtered.focusId) return false;
    if (node.kind === 'computer' || placedChildIds.has(node.id)) return false;

    return matchesSelectedCategories(node, wanted);
  });

  const anchorRow =
    wanted.size === 0
      ? buildAnchorGroupRow(
          remaining,
          filtered,
          itemById,
          isComputerFocus ? 'Ligados a esta máquina' : 'Ligados ao ponto de partida',
        )
      : null;
  const workRows = buildWorkGroupRows(
    remaining,
    filtered,
    itemById,
    isComputerFocus,
    computerRows.length > 0,
  );

  if (isComputerFocus) {
    return [...(anchorRow ? [anchorRow] : []), ...workRows];
  }

  return [...computerRows, ...workRows, ...(anchorRow ? [anchorRow] : [])];
}

function tallyListItem(
  item: TraceabilityListItem,
  counts: Record<TraceabilityFilterKey, number>,
  anchors: { people: number; departments: number },
): void {
  if (item.category) {
    counts[item.category] += 1;
    return;
  }
  if (item.kind === 'person') {
    anchors.people += 1;
    return;
  }
  if (item.kind === 'department') {
    anchors.departments += 1;
  }
}

/** Resumo curto para o rodapé da lista e barra de cards, fiel aos itens visíveis. */
export function traceabilityItemsSummaryText(items: readonly TraceabilityListItem[]): string {
  const counts: Record<TraceabilityFilterKey, number> = {
    computer: 0,
    ticket: 0,
    stock: 0,
    disposal: 0,
    task: 0,
  };
  const anchors = { people: 0, departments: 0 };

  for (const item of items) {
    tallyListItem(item, counts, anchors);
  }

  const parts = TRACEABILITY_FILTER_KEYS.filter((key) => counts[key] > 0).map((key) => {
    const total = counts[key];
    const [singular, plural] = SUMMARY_NOUNS[key];
    return `${total} ${total === 1 ? singular : plural}`;
  });
  if (anchors.people > 0) {
    parts.push(`${anchors.people} ${anchors.people === 1 ? 'pessoa' : 'pessoas'}`);
  }
  if (anchors.departments > 0) {
    parts.push(
      `${anchors.departments} ${anchors.departments === 1 ? 'departamento' : 'departamentos'}`,
    );
  }

  return parts.join(' · ');
}
