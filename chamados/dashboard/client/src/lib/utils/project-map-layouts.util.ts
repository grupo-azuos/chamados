import { type Edge, MarkerType, type Node } from '@xyflow/svelte';
import {
  deadlineDaysDiff,
  softwareProjectStatusLabel,
} from '@template/shared/domain/software-project.util';

import { type StatusBadgeTone } from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
import { type AzuosCardColor, cardToneClasses } from '$lib/utils/card-tone.util';
import {
  formatShortDate,
  isUrgentItem,
  localTodayIso,
  type ProjectMapCluster,
  type ProjectMapStatusFilter,
  type ProjectMapView,
  type ProjectMapWorkItem,
  type ProjectMapWorkStatus,
} from '$lib/utils/project-map.util';

/**
 * CONSTRUTORES DE LAYOUT DO MAPA DE PROJETOS — projeções puras para as quatro visões além de
 * Clusters:
 *
 * 1. **Timeline Fluxo**: colunas cronológicas reais (sem colunas vazias) × raias recolhíveis por
 *    projeto no canvas interativo (`@xyflow/svelte`).
 * 2. **Árvore Progressiva**: raiz → projetos recolhíveis → entregas/itens sob demanda.
 * 3. **Constelação**: hub central com projetos distribuídos nos 4 quadrantes (esquerda/direita) e
 *    dependências cruzadas opcionais.
 * 4. **Roadmap Gantt**: linha do tempo horizontal por semanas com barras de duração, marcos e
 *    marcador de hoje.
 */

export const CANVAS_DONE_LIMIT = 4;
export const CANVAS_DONE_FILTER_LIMIT = 8;

const CARD_WIDTH = 268;
const CARD_HEIGHT = 128;
const CARD_GAP = 16;
const LANE_WIDTH = 256;
const COL_WIDTH = 300;
const COL_GAP = 24;
const COL_START_X = LANE_WIDTH + 32;
const COL_HEADER_H = 68;
const LANE_PAD_Y = 20;
const COLLAPSED_LANE_H = 74;
const MIN_OPEN_LANE_H = 168;
const HUB_WIDTH = 264;
const HUB_HEIGHT = 112;
const PROJECT_HUB_WIDTH = 248;
const PROJECT_HUB_HEIGHT = 112;
const TREE_PROJECT_X = 340;
const TREE_LEAF_X = 656;
const TREE_SECOND_COL_X = 948;
const CONSTELLATION_PROJECT_OFFSET = 336;
const CONSTELLATION_TIER1_OFFSET = 648;
const CONSTELLATION_TIER2_OFFSET = 944;
const MAX_TIMELINE_DONE_MONTHS = 3;
const GANTT_DAY_MS = 24 * 60 * 60 * 1000;

export const GANTT_RANGE_PRESETS = ['1m', '2m', '3m', 'custom'] as const;
export type GanttRangePreset = (typeof GANTT_RANGE_PRESETS)[number];

export const GANTT_RANGE_OPTIONS: { value: GanttRangePreset; label: string }[] = [
  { value: '1m', label: '1 mês' },
  { value: '2m', label: '2 meses' },
  { value: '3m', label: '3 meses' },
  { value: 'custom', label: 'Personalizado' },
];

export type GanttCustomRange = {
  from: string | null;
  to: string | null;
};

const PT_MONTHS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export type ProjectMapCanvasMode = 'timeline' | 'tree' | 'constellation';

export type ProjectMapFlowWorkNodeData = {
  item: ProjectMapWorkItem;
  isSelected: boolean;
  isDimmed: boolean;
  isCritical: boolean;
  accentColor: string;
};

export type ProjectMapFlowLaneNodeData = {
  cluster: ProjectMapCluster;
  statusLabel: string;
  visibleCount: number;
  hiddenDoneCount: number;
  isCollapsed: boolean;
  isDimmed: boolean;
  mode: ProjectMapCanvasMode;
  side?: 'left' | 'right';
};

export type ProjectMapFlowHubNodeData = {
  eyebrow: string;
  title: string;
  subtitle: string;
  percentage: number;
  projectCount: number;
};

export type ProjectMapFlowColumnNodeData = {
  key: string;
  label: string;
  hint: string;
  count: number;
  tone: StatusBadgeTone;
  isHighlight: boolean;
};

export type ProjectMapFlowCollapsedNodeData = {
  projectId: number;
  projectName: string;
  count: number;
  tone: AzuosCardColor;
  isDimmed: boolean;
};

export type ProjectMapGraphResult = {
  nodes: Node[];
  edges: Edge[];
  visibleItems: ProjectMapWorkItem[];
  hiddenDoneCount: number;
  summaryText: string;
};

export type CanvasBudgetResult = {
  items: ProjectMapWorkItem[];
  hiddenDoneCount: number;
};

export type TimelineColumnDef = {
  key: string;
  label: string;
  hint: string;
  tone: StatusBadgeTone;
  isHighlight: boolean;
  order: number;
};

export type ProjectMapGanttBar = {
  item: ProjectMapWorkItem;
  startIso: string;
  endIso: string;
  leftPct: number;
  widthPct: number;
  isMilestone: boolean;
  clampedLeft: boolean;
  clampedRight: boolean;
};

export type ProjectMapGanttRow = {
  cluster: ProjectMapCluster;
  targetDateIso: string | null;
  targetPct: number | null;
  bars: ProjectMapGanttBar[];
  undatedItems: ProjectMapWorkItem[];
};

export type ProjectMapGanttTick = {
  iso: string;
  label: string;
  leftPct: number;
  widthPct: number;
};

export type ProjectMapGanttData = {
  startIso: string;
  endIso: string;
  totalDays: number;
  todayIso: string;
  todayPct: number | null;
  ticks: ProjectMapGanttTick[];
  rows: ProjectMapGanttRow[];
  datedCount: number;
  outsideWindowCount: number;
  undatedCount: number;
};

type LaneSlice = {
  cluster: ProjectMapCluster;
  items: ProjectMapWorkItem[];
  hiddenDoneCount: number;
};

type GanttResolvedSpan = {
  item: ProjectMapWorkItem;
  startIso: string;
  endIso: string;
};

export function workNodeIdOf(key: string): string {
  return `work::${key}`;
}

export function laneNodeIdOf(projectId: number): string {
  return `lane::${projectId}`;
}

export function statusColorOf(status: ProjectMapWorkStatus, isOverdue = false): string {
  if (isOverdue || status === 'blocked') return 'var(--hue-red)';
  if (status === 'done') return 'var(--hue-green)';
  if (status === 'review') return 'var(--hue-yellow)';
  if (status === 'active') return 'var(--hue-blue)';

  return 'var(--hue-slate)';
}

/** Mantém todos os itens ativos/pendentes e limita concluídos antigos no canvas para 60fps. */
export function selectCanvasItems(
  items: readonly ProjectMapWorkItem[],
  statusFilter: ProjectMapStatusFilter,
): CanvasBudgetResult {
  const doneLimit = statusFilter === 'done' ? CANVAS_DONE_FILTER_LIMIT : CANVAS_DONE_LIMIT;
  const openItems = items.filter((item) => item.status !== 'done');
  const doneItems = items.filter((item) => item.status === 'done');
  const keptDone = doneItems.slice(0, doneLimit);

  return {
    items: [...openItems, ...keptDone],
    hiddenDoneCount: Math.max(0, doneItems.length - keptDone.length),
  };
}

function enqueueUnvisited(
  keys: readonly string[],
  byKey: ReadonlyMap<string, ProjectMapWorkItem>,
  visited: Set<string>,
  queue: string[],
): void {
  for (const next of keys) {
    if (visited.has(next) || !byKey.has(next)) continue;
    visited.add(next);
    queue.push(next);
  }
}

/** Encontra toda a cadeia conectada a um item via BFS em `relatedKeys`. */
export function connectedKeysOf(
  allItems: readonly ProjectMapWorkItem[],
  focusKey: string | null,
): Set<string> {
  if (!focusKey) return new Set();
  const byKey = new Map(allItems.map((item) => [item.key, item]));
  if (!byKey.has(focusKey)) return new Set();

  const visited = new Set<string>([focusKey]);
  const queue = [focusKey];

  while (queue.length > 0) {
    const item = byKey.get(queue.shift()!);
    if (item) enqueueUnvisited(item.relatedKeys, byKey, visited, queue);
  }

  return visited;
}

function isoDateOf(item: ProjectMapWorkItem): string | null {
  if (item.dueDate) return item.dueDate;
  if (item.eventDate && item.eventDate.length >= 10) return item.eventDate.slice(0, 10);

  return item.startDate;
}

function formatMonthLabel(yearMonth: string): string {
  const [year, monthRaw] = yearMonth.split('-');
  const name = PT_MONTHS[Number(monthRaw) - 1];
  if (!year || !name) return yearMonth;

  return `${name} ${year}`;
}

function doneMonthKeyOf(item: ProjectMapWorkItem): string {
  const iso = isoDateOf(item);
  if (!iso || !/^\d{4}-\d{2}/.test(iso)) return 'done:undated';

  return `month:${iso.slice(0, 7)}`;
}

function timelineColumnKeyOf(
  item: ProjectMapWorkItem,
  recentMonths: ReadonlySet<string>,
): string {
  if (item.status === 'done') {
    const monthKey = doneMonthKeyOf(item);
    if (monthKey === 'done:undated') return 'done:undated';

    return recentMonths.has(monthKey) ? monthKey : 'done:older';
  }
  if (item.deadlineState === 'overdue') return 'open:overdue';
  if (item.deadlineState === 'today' || item.deadlineState === 'soon') return 'open:this_week';
  if (item.deadlineState === 'upcoming') return 'open:upcoming';
  if (item.status === 'planned') return 'open:planned';

  return 'open:in_flow';
}

function collectRecentDoneMonths(items: readonly ProjectMapWorkItem[]): Set<string> {
  const months = new Set<string>();
  for (const item of items) {
    if (item.status !== 'done') continue;
    const key = doneMonthKeyOf(item);
    if (key.startsWith('month:')) months.add(key);
  }

  return new Set([...months].sort().slice(-MAX_TIMELINE_DONE_MONTHS));
}

const STATIC_TIMELINE_COLUMNS: Record<string, Omit<TimelineColumnDef, 'key'>> = {
  'done:older': {
    label: 'Anteriores',
    hint: 'Entregas mais antigas',
    tone: 'success',
    isHighlight: false,
    order: 10,
  },
  'done:undated': {
    label: 'Concluídos',
    hint: 'Sem data registrada',
    tone: 'success',
    isHighlight: false,
    order: 45,
  },
  'open:overdue': {
    label: 'Atrasados',
    hint: 'Prazo já venceu',
    tone: 'danger',
    isHighlight: true,
    order: 60,
  },
  'open:in_flow': {
    label: 'Em andamento',
    hint: 'Ativos e revisões',
    tone: 'info',
    isHighlight: true,
    order: 70,
  },
  'open:this_week': {
    label: 'Esta semana',
    hint: 'Hoje ou próximos 7 dias',
    tone: 'warning',
    isHighlight: true,
    order: 80,
  },
  'open:upcoming': {
    label: 'Próximas entregas',
    hint: 'Acima de 7 dias',
    tone: 'info',
    isHighlight: false,
    order: 90,
  },
  'open:planned': {
    label: 'Planejados',
    hint: 'Em fila sem data',
    tone: 'neutral',
    isHighlight: false,
    order: 100,
  },
};

function describeTimelineColumn(key: string): TimelineColumnDef {
  if (key.startsWith('month:')) {
    return {
      key,
      label: formatMonthLabel(key.slice(6)),
      hint: 'Concluídos no mês',
      tone: 'success',
      isHighlight: false,
      order: 20,
    };
  }
  const meta = STATIC_TIMELINE_COLUMNS[key] ?? STATIC_TIMELINE_COLUMNS['open:in_flow']!;

  return { key, ...meta };
}

function compareTimelineColumns(a: TimelineColumnDef, b: TimelineColumnDef): number {
  if (a.order !== b.order) return a.order - b.order;

  return a.key.localeCompare(b.key);
}

function isCriticalItem(item: ProjectMapWorkItem): boolean {
  return isUrgentItem(item) || item.status === 'review';
}

function buildFocusSet(
  allItems: readonly ProjectMapWorkItem[],
  isolatedKey: string | null,
  criticalOnly: boolean,
): Set<string> | null {
  if (isolatedKey) return connectedKeysOf(allItems, isolatedKey);
  if (!criticalOnly) return null;

  const focus = new Set<string>();
  for (const item of allItems) {
    if (!isCriticalItem(item)) continue;
    connectedKeysOf(allItems, item.key).forEach((key) => focus.add(key));
  }

  return focus;
}

function isDimmedItem(key: string, focusSet: ReadonlySet<string> | null): boolean {
  return focusSet !== null && !focusSet.has(key);
}

function relationEdgeOf(
  item: ProjectMapWorkItem,
  relKey: string,
  pairId: string,
  opts: {
    focusSet: ReadonlySet<string> | null;
    selectedKey: string | null;
    sourceHandle: string;
    targetHandle: string;
    dashed: boolean;
  },
): Edge {
  const inFocus = Boolean(opts.focusSet?.has(item.key) && opts.focusSet.has(relKey));
  const isActive = opts.selectedKey === item.key || opts.selectedKey === relKey || inFocus;
  const dimmed = opts.focusSet !== null && !isActive;
  const stroke = isCriticalItem(item) ? 'var(--hue-red)' : 'var(--primary)';
  const dash = opts.dashed ? ' stroke-dasharray: 5 4;' : '';

  return {
    id: `rel::${pairId}`,
    source: workNodeIdOf(item.key),
    target: workNodeIdOf(relKey),
    sourceHandle: opts.sourceHandle,
    targetHandle: opts.targetHandle,
    type: 'default',
    animated: isActive,
    style: `stroke: ${stroke}; stroke-width: ${isActive ? 2 : 1.5}px; opacity: ${dimmed ? 0.14 : 0.78};${dash}`,
    markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: stroke },
  };
}

function collectItemRelationEdges(
  item: ProjectMapWorkItem,
  keySet: ReadonlySet<string>,
  seen: Set<string>,
  opts: {
    focusSet: ReadonlySet<string> | null;
    selectedKey: string | null;
    sourceHandle: string;
    targetHandle: string;
    dashed: boolean;
  },
): Edge[] {
  const out: Edge[] = [];
  for (const relKey of item.relatedKeys) {
    if (!keySet.has(relKey)) continue;
    const pairId = item.key < relKey ? `${item.key}__${relKey}` : `${relKey}__${item.key}`;
    if (seen.has(pairId)) continue;
    seen.add(pairId);
    out.push(relationEdgeOf(item, relKey, pairId, opts));
  }

  return out;
}

function buildRelationEdges(
  visibleItems: readonly ProjectMapWorkItem[],
  focusSet: ReadonlySet<string> | null,
  selectedKey: string | null,
  sourceHandle: string,
  targetHandle: string,
  dashed: boolean,
): Edge[] {
  const keySet = new Set(visibleItems.map((item) => item.key));
  const seen = new Set<string>();
  const opts = { focusSet, selectedKey, sourceHandle, targetHandle, dashed };

  return visibleItems.flatMap((item) => collectItemRelationEdges(item, keySet, seen, opts));
}

function sliceClustersForCanvas(
  view: ProjectMapView,
  statusFilter: ProjectMapStatusFilter,
): { slices: LaneSlice[]; visibleItems: ProjectMapWorkItem[]; hiddenDoneCount: number } {
  const slices: LaneSlice[] = [];
  const visibleItems: ProjectMapWorkItem[] = [];
  let hiddenDoneCount = 0;

  for (const cluster of view.clusters) {
    const budget = selectCanvasItems(cluster.items, statusFilter);
    if (budget.items.length === 0) continue;
    slices.push({ cluster, items: budget.items, hiddenDoneCount: budget.hiddenDoneCount });
    visibleItems.push(...budget.items);
    hiddenDoneCount += budget.hiddenDoneCount;
  }

  return { slices, visibleItems, hiddenDoneCount };
}

function buildTimelineColumns(items: readonly ProjectMapWorkItem[]): {
  columns: TimelineColumnDef[];
  columnKeyByItem: Map<string, string>;
  countByColumn: Map<string, number>;
} {
  const recentMonths = collectRecentDoneMonths(items);
  const columnKeyByItem = new Map<string, string>();
  const countByColumn = new Map<string, number>();

  for (const item of items) {
    const colKey = timelineColumnKeyOf(item, recentMonths);
    columnKeyByItem.set(item.key, colKey);
    countByColumn.set(colKey, (countByColumn.get(colKey) ?? 0) + 1);
  }

  const columns = [...countByColumn.keys()].map(describeTimelineColumn).sort(compareTimelineColumns);

  return { columns, columnKeyByItem, countByColumn };
}

function workNodeOf(
  item: ProjectMapWorkItem,
  x: number,
  y: number,
  selectedKey: string | null,
  focusSet: ReadonlySet<string> | null,
): Node<ProjectMapFlowWorkNodeData> {
  return {
    id: workNodeIdOf(item.key),
    type: 'workItem',
    position: { x, y },
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    draggable: false,
    data: {
      item,
      isSelected: selectedKey === item.key,
      isDimmed: isDimmedItem(item.key, focusSet),
      isCritical: isCriticalItem(item),
      accentColor: statusColorOf(item.status, item.deadlineState === 'overdue'),
    },
  };
}

function groupSliceByColumn(
  items: readonly ProjectMapWorkItem[],
  columnKeyByItem: ReadonlyMap<string, string>,
): Map<string, ProjectMapWorkItem[]> {
  const byCol = new Map<string, ProjectMapWorkItem[]>();
  for (const item of items) {
    const colKey = columnKeyByItem.get(item.key)!;
    const list = byCol.get(colKey) ?? [];
    list.push(item);
    byCol.set(colKey, list);
  }

  return byCol;
}

function timelineCellNodesOf(
  slice: LaneSlice,
  col: TimelineColumnDef,
  colX: number,
  cellItems: readonly ProjectMapWorkItem[],
  ctx: {
    cursorY: number;
    rowHeight: number;
    isCollapsed: boolean;
    laneDimmed: boolean;
    selectedKey: string | null;
    focusSet: ReadonlySet<string> | null;
  },
): Node[] {
  if (ctx.isCollapsed) {
    return [
      {
        id: `collapsed::${slice.cluster.project.id}::${col.key}`,
        type: 'collapsedPill',
        position: { x: colX + 36, y: ctx.cursorY + 18 },
        width: COL_WIDTH - 72,
        height: 38,
        draggable: false,
        data: {
          projectId: slice.cluster.project.id,
          projectName: slice.cluster.project.name,
          count: cellItems.length,
          tone: slice.cluster.tone,
          isDimmed: ctx.laneDimmed,
        } satisfies ProjectMapFlowCollapsedNodeData,
      },
    ];
  }

  const stackHeight = cellItems.length * CARD_HEIGHT + (cellItems.length - 1) * CARD_GAP;
  const startY = ctx.cursorY + Math.max(LANE_PAD_Y, Math.round((ctx.rowHeight - stackHeight) / 2));
  const cardX = colX + Math.round((COL_WIDTH - CARD_WIDTH) / 2);

  return cellItems.map((item, idx) =>
    workNodeOf(item, cardX, startY + idx * (CARD_HEIGHT + CARD_GAP), ctx.selectedKey, ctx.focusSet),
  );
}

function layoutTimelineLane(
  slice: LaneSlice,
  columns: readonly TimelineColumnDef[],
  columnKeyByItem: ReadonlyMap<string, string>,
  ctx: {
    cursorY: number;
    isCollapsed: boolean;
    selectedKey: string | null;
    focusSet: ReadonlySet<string> | null;
  },
): { laneNode: Node; cellNodes: Node[]; flowEdges: Edge[]; rowHeight: number } {
  const projectId = slice.cluster.project.id;
  const byCol = groupSliceByColumn(slice.items, columnKeyByItem);
  const maxStack = Math.max(1, ...[...byCol.values()].map((list) => list.length));
  const rowHeight = ctx.isCollapsed
    ? COLLAPSED_LANE_H
    : Math.max(MIN_OPEN_LANE_H, maxStack * CARD_HEIGHT + (maxStack - 1) * CARD_GAP + LANE_PAD_Y * 2);
  const laneDimmed = ctx.focusSet !== null && !slice.items.some((item) => ctx.focusSet!.has(item.key));

  const laneHeight = ctx.isCollapsed ? COLLAPSED_LANE_H : PROJECT_HUB_HEIGHT;
  const laneNode: Node<ProjectMapFlowLaneNodeData> = {
    id: laneNodeIdOf(projectId),
    type: 'lane',
    position: { x: 0, y: ctx.cursorY + Math.round((rowHeight - laneHeight) / 2) },
    width: LANE_WIDTH,
    height: laneHeight,
    draggable: false,
    data: {
      cluster: slice.cluster,
      statusLabel: softwareProjectStatusLabel(slice.cluster.project.status),
      visibleCount: slice.items.length,
      hiddenDoneCount: slice.hiddenDoneCount,
      isCollapsed: ctx.isCollapsed,
      isDimmed: laneDimmed,
      mode: 'timeline',
    },
  };

  const cellNodes: Node[] = [];
  const flowEdges: Edge[] = [];
  let previousTailId: string | null = null;

  columns.forEach((col, colIndex) => {
    const cellItems = byCol.get(col.key) ?? [];
    if (cellItems.length === 0) return;
    const colX = COL_START_X + colIndex * (COL_WIDTH + COL_GAP);
    cellNodes.push(
      ...timelineCellNodesOf(slice, col, colX, cellItems, {
        cursorY: ctx.cursorY,
        rowHeight,
        isCollapsed: ctx.isCollapsed,
        laneDimmed,
        selectedKey: ctx.selectedKey,
        focusSet: ctx.focusSet,
      }),
    );
    if (ctx.isCollapsed) return;

    const firstId = workNodeIdOf(cellItems[0]!.key);
    if (previousTailId) {
      flowEdges.push({
        id: `flow::${previousTailId}::${firstId}`,
        source: previousTailId,
        target: firstId,
        sourceHandle: 'right',
        targetHandle: 'left',
        type: 'smoothstep',
        style: `stroke: var(--muted-foreground); stroke-width: 1.25px; opacity: ${laneDimmed ? 0.1 : 0.32};`,
      });
    }
    previousTailId = workNodeIdOf(cellItems[cellItems.length - 1]!.key);
  });

  return { laneNode, cellNodes, flowEdges, rowHeight };
}

/** Constrói o grafo da visão **Timeline Fluxo** (colunas cronológicas × raias recolhíveis). */
export function buildTimelineFlowGraph(
  view: ProjectMapView,
  options: {
    statusFilter: ProjectMapStatusFilter;
    collapsedProjectIds: readonly number[];
    selectedKey: string | null;
    isolatedKey: string | null;
    criticalOnly: boolean;
  },
): ProjectMapGraphResult {
  const { slices, visibleItems, hiddenDoneCount } = sliceClustersForCanvas(view, options.statusFilter);
  if (slices.length === 0) {
    return { nodes: [], edges: [], visibleItems: [], hiddenDoneCount: 0, summaryText: '' };
  }

  const { columns, columnKeyByItem, countByColumn } = buildTimelineColumns(visibleItems);
  const focusSet = buildFocusSet(visibleItems, options.isolatedKey, options.criticalOnly);
  const collapsedSet = new Set(options.collapsedProjectIds);

  const laneNodes: Node[] = [];
  const itemNodes: Node[] = [];
  const flowEdges: Edge[] = [];
  let cursorY = COL_HEADER_H + 12;

  for (const slice of slices) {
    const lane = layoutTimelineLane(slice, columns, columnKeyByItem, {
      cursorY,
      isCollapsed: collapsedSet.has(slice.cluster.project.id),
      selectedKey: options.selectedKey,
      focusSet,
    });
    laneNodes.push(lane.laneNode);
    itemNodes.push(...lane.cellNodes);
    flowEdges.push(...lane.flowEdges);
    cursorY += lane.rowHeight + 16;
  }

  const columnNodes: Node<ProjectMapFlowColumnNodeData>[] = columns.map((col, idx) => ({
    id: `col::${col.key}`,
    type: 'column',
    position: { x: COL_START_X + idx * (COL_WIDTH + COL_GAP), y: 0 },
    width: COL_WIDTH,
    height: cursorY + 8,
    draggable: false,
    selectable: false,
    zIndex: -1,
    data: {
      key: col.key,
      label: col.label,
      hint: col.hint,
      count: countByColumn.get(col.key) ?? 0,
      tone: col.tone,
      isHighlight: col.isHighlight,
    },
  }));

  const relationEdges = buildRelationEdges(
    visibleItems,
    focusSet,
    options.selectedKey,
    'right',
    'left',
    true,
  );
  const summaryParts = [
    `Eixo X: ${columns.length} ${columns.length === 1 ? 'período' : 'períodos'}`,
    `Eixo Y: ${slices.length} ${slices.length === 1 ? 'projeto' : 'projetos'} recolhíveis`,
  ];
  if (hiddenDoneCount > 0) summaryParts.push(`+${hiddenDoneCount} concluídos em Clusters`);

  return {
    nodes: [...columnNodes, ...laneNodes, ...itemNodes],
    edges: [...flowEdges, ...relationEdges],
    visibleItems,
    hiddenDoneCount,
    summaryText: summaryParts.join(' · '),
  };
}

function buildRootHubData(view: ProjectMapView, slicesCount: number): ProjectMapFlowHubNodeData {
  const single = slicesCount === 1 ? view.clusters.find((c) => c.items.length > 0) : null;
  const percentage =
    view.summary.total > 0 ? Math.round((view.summary.done / view.summary.total) * 100) : 0;

  return {
    eyebrow: single ? softwareProjectStatusLabel(single.project.status) : 'Portfólio de Sistemas',
    title: single ? single.project.name : 'Mapa de Projetos',
    subtitle: `${view.summary.done}/${view.summary.total} concluídos · ${percentage}%`,
    percentage,
    projectCount: slicesCount,
  };
}

function layoutTreeBranch(
  slice: LaneSlice,
  ctx: {
    cursorY: number;
    isExpanded: boolean;
    selectedKey: string | null;
    focusSet: ReadonlySet<string> | null;
  },
): { nodes: Node[]; edges: Edge[]; blockHeight: number } {
  const projectId = slice.cluster.project.id;
  const projectNodeId = laneNodeIdOf(projectId);
  const projectColor = cardToneClasses(slice.cluster.tone).color;
  const laneDimmed = ctx.focusSet !== null && !slice.items.some((item) => ctx.focusSet!.has(item.key));
  const splitAt = slice.items.length > 6 ? Math.ceil(slice.items.length / 2) : slice.items.length;
  const blockHeight = ctx.isExpanded
    ? Math.max(PROJECT_HUB_HEIGHT, splitAt * CARD_HEIGHT + (splitAt - 1) * CARD_GAP)
    : PROJECT_HUB_HEIGHT;

  const nodes: Node[] = [
    {
      id: projectNodeId,
      type: 'lane',
      position: { x: TREE_PROJECT_X, y: ctx.cursorY + Math.round((blockHeight - PROJECT_HUB_HEIGHT) / 2) },
      width: PROJECT_HUB_WIDTH,
      height: PROJECT_HUB_HEIGHT,
      draggable: false,
      data: {
        cluster: slice.cluster,
        statusLabel: softwareProjectStatusLabel(slice.cluster.project.status),
        visibleCount: slice.items.length,
        hiddenDoneCount: slice.hiddenDoneCount,
        isCollapsed: !ctx.isExpanded,
        isDimmed: laneDimmed,
        mode: 'tree',
      } satisfies ProjectMapFlowLaneNodeData,
    },
  ];
  const edges: Edge[] = [
    {
      id: `tree::root::${projectId}`,
      source: 'hub::root',
      target: projectNodeId,
      sourceHandle: 'right',
      targetHandle: 'left',
      type: 'default',
      style: `stroke: ${projectColor}; stroke-width: 2px; opacity: ${laneDimmed ? 0.16 : 0.72};`,
    },
  ];

  if (!ctx.isExpanded) return { nodes, edges, blockHeight };

  slice.items.forEach((item, idx) => {
    const col = idx < splitAt ? 0 : 1;
    const row = col === 0 ? idx : idx - splitAt;
    const node = workNodeOf(
      item,
      col === 0 ? TREE_LEAF_X : TREE_SECOND_COL_X,
      ctx.cursorY + row * (CARD_HEIGHT + CARD_GAP),
      ctx.selectedKey,
      ctx.focusSet,
    );
    nodes.push(node);
    edges.push({
      id: `tree::${projectId}::${item.key}`,
      source: projectNodeId,
      target: node.id,
      sourceHandle: 'right',
      targetHandle: 'left',
      type: 'default',
      style: `stroke: ${projectColor}; stroke-width: 1.5px; opacity: ${isDimmedItem(item.key, ctx.focusSet) ? 0.14 : 0.56};`,
    });
  });

  return { nodes, edges, blockHeight };
}

/** Constrói o grafo da visão **Árvore Progressiva** (Raiz → Projetos expansíveis → Itens). */
export function buildProgressiveTreeGraph(
  view: ProjectMapView,
  options: {
    statusFilter: ProjectMapStatusFilter;
    expandedProjectIds: readonly number[];
    selectedKey: string | null;
    isolatedKey: string | null;
  },
): ProjectMapGraphResult {
  const { slices, visibleItems, hiddenDoneCount } = sliceClustersForCanvas(view, options.statusFilter);
  if (slices.length === 0) {
    return { nodes: [], edges: [], visibleItems: [], hiddenDoneCount: 0, summaryText: '' };
  }

  const expandedSet = new Set(options.expandedProjectIds);
  const renderedItems = slices.flatMap((slice) =>
    expandedSet.has(slice.cluster.project.id) ? slice.items : [],
  );
  const focusSet = buildFocusSet(renderedItems, options.isolatedKey, false);

  const nodes: Node[] = [];
  const edges: Edge[] = [];
  let cursorY = 0;

  for (const slice of slices) {
    const branch = layoutTreeBranch(slice, {
      cursorY,
      isExpanded: expandedSet.has(slice.cluster.project.id),
      selectedKey: options.selectedKey,
      focusSet,
    });
    nodes.push(...branch.nodes);
    edges.push(...branch.edges);
    cursorY += branch.blockHeight + 28;
  }

  const totalHeight = Math.max(HUB_HEIGHT, cursorY - 28);
  nodes.unshift({
    id: 'hub::root',
    type: 'hub',
    position: { x: 0, y: Math.round((totalHeight - HUB_HEIGHT) / 2) },
    width: HUB_WIDTH,
    height: HUB_HEIGHT,
    draggable: false,
    data: buildRootHubData(view, slices.length),
  });

  const relationEdges = buildRelationEdges(
    renderedItems,
    focusSet,
    options.selectedKey,
    'right',
    'left',
    true,
  );
  const expandedCount = slices.filter((s) => expandedSet.has(s.cluster.project.id)).length;
  const summaryParts = [
    `Árvore progressiva · ${expandedCount}/${slices.length} projetos abertos`,
    'Clique no projeto para expandir ou recolher',
  ];
  if (hiddenDoneCount > 0) summaryParts.push(`+${hiddenDoneCount} concluídos em Clusters`);

  return {
    nodes,
    edges: [...edges, ...relationEdges],
    visibleItems,
    hiddenDoneCount,
    summaryText: summaryParts.join(' · '),
  };
}

function placeConstellationTier(
  list: readonly ProjectMapWorkItem[],
  ctx: {
    x: number;
    cursorY: number;
    blockHeight: number;
    projectId: number;
    projectNodeId: string;
    projectColor: string;
    isRight: boolean;
    selectedKey: string | null;
    focusSet: ReadonlySet<string> | null;
  },
): { nodes: Node[]; edges: Edge[] } {
  const stackH = list.length * CARD_HEIGHT + Math.max(0, list.length - 1) * CARD_GAP;
  const startY = ctx.cursorY + Math.round((ctx.blockHeight - stackH) / 2);
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  list.forEach((item, idx) => {
    const node = workNodeOf(
      item,
      ctx.x,
      startY + idx * (CARD_HEIGHT + CARD_GAP),
      ctx.selectedKey,
      ctx.focusSet,
    );
    nodes.push(node);
    edges.push({
      id: `const::${ctx.projectId}::${item.key}`,
      source: ctx.projectNodeId,
      target: node.id,
      sourceHandle: ctx.isRight ? 'right' : 'left',
      targetHandle: ctx.isRight ? 'left' : 'right',
      type: 'default',
      style: `stroke: ${ctx.projectColor}; stroke-width: 1.5px; opacity: ${isDimmedItem(item.key, ctx.focusSet) ? 0.14 : 0.56};`,
    });
  });

  return { nodes, edges };
}

function layoutConstellationSide(
  sideSlices: readonly LaneSlice[],
  side: 'left' | 'right',
  options: { selectedKey: string | null; focusSet: ReadonlySet<string> | null },
): { nodes: Node[]; edges: Edge[] } {
  const isRight = side === 'right';
  const blocks = sideSlices.map((slice) => {
    const rows = Math.max(1, Math.min(4, slice.items.length), Math.max(0, slice.items.length - 4));
    const height = Math.max(PROJECT_HUB_HEIGHT, rows * CARD_HEIGHT + (rows - 1) * CARD_GAP);

    return { slice, height };
  });

  const totalHeight =
    blocks.reduce((acc, block) => acc + block.height, 0) + Math.max(0, blocks.length - 1) * 32;
  const projectX = isRight
    ? CONSTELLATION_PROJECT_OFFSET
    : -CONSTELLATION_PROJECT_OFFSET - PROJECT_HUB_WIDTH;
  const tier1X = isRight ? CONSTELLATION_TIER1_OFFSET : -CONSTELLATION_TIER1_OFFSET - CARD_WIDTH;
  const tier2X = isRight ? CONSTELLATION_TIER2_OFFSET : -CONSTELLATION_TIER2_OFFSET - CARD_WIDTH;

  const nodes: Node[] = [];
  const edges: Edge[] = [];
  let cursorY = -Math.round(totalHeight / 2);

  for (const { slice, height } of blocks) {
    const projectId = slice.cluster.project.id;
    const projectNodeId = laneNodeIdOf(projectId);
    const projectColor = cardToneClasses(slice.cluster.tone).color;
    const laneDimmed =
      options.focusSet !== null && !slice.items.some((item) => options.focusSet!.has(item.key));

    nodes.push({
      id: projectNodeId,
      type: 'lane',
      position: { x: projectX, y: cursorY + Math.round((height - PROJECT_HUB_HEIGHT) / 2) },
      width: PROJECT_HUB_WIDTH,
      height: PROJECT_HUB_HEIGHT,
      draggable: false,
      data: {
        cluster: slice.cluster,
        statusLabel: softwareProjectStatusLabel(slice.cluster.project.status),
        visibleCount: slice.items.length,
        hiddenDoneCount: slice.hiddenDoneCount,
        isCollapsed: false,
        isDimmed: laneDimmed,
        mode: 'constellation',
        side,
      } satisfies ProjectMapFlowLaneNodeData,
    });

    edges.push({
      id: `const::hub::${projectId}`,
      source: 'hub::center',
      target: projectNodeId,
      sourceHandle: isRight ? 'right' : 'left',
      targetHandle: isRight ? 'left' : 'right',
      type: 'default',
      style: `stroke: ${projectColor}; stroke-width: 2px; opacity: ${laneDimmed ? 0.16 : 0.72};`,
    });

    const tierCtx = {
      cursorY,
      blockHeight: height,
      projectId,
      projectNodeId,
      projectColor,
      isRight,
      selectedKey: options.selectedKey,
      focusSet: options.focusSet,
    };
    const first = placeConstellationTier(slice.items.slice(0, 4), { ...tierCtx, x: tier1X });
    nodes.push(...first.nodes);
    edges.push(...first.edges);

    const rest = slice.items.slice(4);
    if (rest.length > 0) {
      const second = placeConstellationTier(rest, { ...tierCtx, x: tier2X });
      nodes.push(...second.nodes);
      edges.push(...second.edges);
    }

    cursorY += height + 32;
  }

  return { nodes, edges };
}

/** Constrói o grafo da visão **Constelação** (Hub central equilibrado em 4 quadrantes). */
export function buildConstellationGraph(
  view: ProjectMapView,
  options: {
    statusFilter: ProjectMapStatusFilter;
    showCrossLinks: boolean;
    selectedKey: string | null;
    isolatedKey: string | null;
  },
): ProjectMapGraphResult {
  const { slices, visibleItems, hiddenDoneCount } = sliceClustersForCanvas(view, options.statusFilter);
  if (slices.length === 0) {
    return { nodes: [], edges: [], visibleItems: [], hiddenDoneCount: 0, summaryText: '' };
  }

  const focusSet = buildFocusSet(visibleItems, options.isolatedKey, false);
  const rightSlices = slices.filter((_, idx) => idx % 2 === 0);
  const leftSlices = slices.filter((_, idx) => idx % 2 === 1);

  const right = layoutConstellationSide(rightSlices, 'right', {
    selectedKey: options.selectedKey,
    focusSet,
  });
  const left = layoutConstellationSide(leftSlices, 'left', {
    selectedKey: options.selectedKey,
    focusSet,
  });

  const centerNode: Node<ProjectMapFlowHubNodeData> = {
    id: 'hub::center',
    type: 'hub',
    position: { x: -Math.round(HUB_WIDTH / 2), y: -Math.round(HUB_HEIGHT / 2) },
    width: HUB_WIDTH,
    height: HUB_HEIGHT,
    draggable: false,
    data: buildRootHubData(view, slices.length),
  };

  const crossEdges = options.showCrossLinks
    ? buildRelationEdges(visibleItems, focusSet, options.selectedKey, 'right', 'left', true)
    : [];

  const summaryParts = [
    'Proporção equilibrada em 4 quadrantes ao redor dos projetos',
    options.showCrossLinks
      ? 'Linhas tracejadas indicam vínculos entre itens'
      : 'Vínculos cruzados ocultos',
  ];
  if (hiddenDoneCount > 0) summaryParts.push(`+${hiddenDoneCount} concluídos em Clusters`);

  return {
    nodes: [centerNode, ...right.nodes, ...left.nodes],
    edges: [...right.edges, ...left.edges, ...crossEdges],
    visibleItems,
    hiddenDoneCount,
    summaryText: summaryParts.join(' · '),
  };
}

function addIsoDays(iso: string, deltaDays: number): string {
  const d = new Date(Date.parse(`${iso}T12:00:00Z`) + deltaDays * GANTT_DAY_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');

  return `${y}-${m}-${day}`;
}

function snapToMondayIso(iso: string): string {
  const dow = new Date(`${iso}T12:00:00Z`).getUTCDay();

  return addIsoDays(iso, dow === 0 ? -6 : 1 - dow);
}

function resolveGanttSpan(item: ProjectMapWorkItem): { startIso: string; endIso: string } | null {
  const endIso =
    item.dueDate ??
    (item.eventDate && item.eventDate.length >= 10 ? item.eventDate.slice(0, 10) : null) ??
    item.startDate;
  if (!endIso) return null;

  const rawStart = item.startDate ?? endIso;

  return { startIso: rawStart <= endIso ? rawStart : endIso, endIso };
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function tickStepDaysOf(totalDays: number): number {
  if (totalDays > 210) return 30;
  if (totalDays > 95) return 14;

  return 7;
}

function buildGanttTicks(startIso: string, totalDays: number): ProjectMapGanttTick[] {
  const ticks: ProjectMapGanttTick[] = [];
  const stepDays = tickStepDaysOf(totalDays);

  for (let offset = 0; offset < totalDays; offset += stepDays) {
    const tickIso = addIsoDays(startIso, offset);
    const span = Math.min(stepDays, totalDays - offset);
    ticks.push({
      iso: tickIso,
      label: formatShortDate(tickIso),
      leftPct: (offset / totalDays) * 100,
      widthPct: (span / totalDays) * 100,
    });
  }

  return ticks;
}

const PRESET_HALF_DAYS: Record<Exclude<GanttRangePreset, 'custom'>, number> = {
  '1m': 15,
  '2m': 30,
  '3m': 45,
};

function orderedGanttSpan(from: string, to: string): { startIso: string; endIso: string } {
  const [startIso, rawEnd] = from <= to ? [from, to] : [to, from];
  const minEnd = addIsoDays(startIso, 7);

  return { startIso, endIso: rawEnd < minEnd ? minEnd : rawEnd };
}

function resolveCustomGanttWindow(
  customRange?: GanttCustomRange,
): { startIso: string; endIso: string } | null {
  if (!customRange) return null;
  const { from, to } = customRange;
  if (from && to) return orderedGanttSpan(from, to);
  if (from) return { startIso: from, endIso: addIsoDays(from, 30) };
  if (to) return { startIso: addIsoDays(to, -30), endIso: to };

  return null;
}

/** Resolve a janela `[startIso, endIso]` do Gantt para 1–3 meses (centrados em hoje) ou personalizada. */
export function resolveGanttWindow(
  todayIso: string,
  preset: GanttRangePreset = '1m',
  customRange?: GanttCustomRange,
): { startIso: string; endIso: string } {
  if (preset === 'custom') {
    const custom = resolveCustomGanttWindow(customRange);
    if (custom) return custom;
  }

  const half = preset === 'custom' ? PRESET_HALF_DAYS['1m'] : PRESET_HALF_DAYS[preset];

  return {
    startIso: snapToMondayIso(addIsoDays(todayIso, -half)),
    endIso: addIsoDays(todayIso, half),
  };
}

function partitionClusterForGantt(
  cluster: ProjectMapCluster,
  windowStart: string,
  windowEnd: string,
): {
  dated: GanttResolvedSpan[];
  outsideCount: number;
  undated: ProjectMapWorkItem[];
} {
  const dated: GanttResolvedSpan[] = [];
  const undated: ProjectMapWorkItem[] = [];
  let outsideCount = 0;

  for (const item of cluster.items) {
    const span = resolveGanttSpan(item);
    if (!span) {
      undated.push(item);
      continue;
    }
    if (span.endIso < windowStart || span.startIso > windowEnd) {
      outsideCount += 1;
      continue;
    }
    dated.push({ item, ...span });
  }
  dated.sort((a, b) => a.startIso.localeCompare(b.startIso) || a.endIso.localeCompare(b.endIso));

  return { dated, outsideCount, undated };
}

function buildGanttRow(
  cluster: ProjectMapCluster,
  dated: readonly GanttResolvedSpan[],
  undated: readonly ProjectMapWorkItem[],
  pctOf: (iso: string) => number,
): ProjectMapGanttRow {
  const bars: ProjectMapGanttBar[] = dated.map(({ item, startIso, endIso }) => {
    const rawLeft = pctOf(startIso);
    const rawRight = pctOf(addIsoDays(endIso, 1));
    const leftPct = clampPct(rawLeft);
    const rightPct = clampPct(rawRight);
    const isMilestone = startIso === endIso;

    return {
      item,
      startIso,
      endIso,
      leftPct,
      widthPct: Math.max(isMilestone ? 3 : 4, rightPct - leftPct),
      isMilestone,
      clampedLeft: rawLeft < 0,
      clampedRight: rawRight > 100,
    };
  });

  const targetIso = cluster.project.targetDate ?? null;
  const targetRaw = targetIso ? pctOf(targetIso) : null;

  return {
    cluster,
    targetDateIso: targetIso,
    targetPct: targetRaw !== null && targetRaw >= 0 && targetRaw <= 100 ? targetRaw : null,
    bars,
    undatedItems: [...undated],
  };
}

export type BuildGanttOptions = {
  todayIso?: string;
  preset?: GanttRangePreset;
  customRange?: GanttCustomRange;
};

/** Constrói a linha do tempo horizontal da visão **Roadmap Gantt** dentro da janela escolhida. */
export function buildGanttData(
  view: ProjectMapView,
  options: string | BuildGanttOptions = {},
): ProjectMapGanttData {
  const normalized: BuildGanttOptions =
    typeof options === 'string' ? { todayIso: options } : options;
  const todayIso = normalized.todayIso ?? localTodayIso();
  const preset = normalized.preset ?? '1m';
  const { startIso, endIso } = resolveGanttWindow(todayIso, preset, normalized.customRange);
  const totalDays = Math.max(7, deadlineDaysDiff(endIso, startIso));
  const pctOf = (iso: string) => (deadlineDaysDiff(iso, startIso) / totalDays) * 100;

  let outsideWindowCount = 0;
  const allRows: ProjectMapGanttRow[] = view.clusters.map((cluster) => {
    const part = partitionClusterForGantt(cluster, startIso, endIso);
    outsideWindowCount += part.outsideCount;

    return buildGanttRow(cluster, part.dated, part.undated, pctOf);
  });

  const visibleRows = allRows.filter((row) => row.bars.length > 0 || row.targetPct !== null);
  const todayRaw = pctOf(todayIso);

  return {
    startIso,
    endIso,
    totalDays,
    todayIso,
    todayPct: todayRaw >= 0 && todayRaw <= 100 ? todayRaw : null,
    ticks: buildGanttTicks(startIso, totalDays),
    rows: visibleRows,
    datedCount: visibleRows.reduce((sum, row) => sum + row.bars.length, 0),
    outsideWindowCount,
    undatedCount: allRows.reduce((sum, row) => sum + row.undatedItems.length, 0),
  };
}
