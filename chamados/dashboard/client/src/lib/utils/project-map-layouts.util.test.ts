import { describe, expect, it } from 'vitest';

import { projectMapEntryFixture } from './project-map.fixture.test-support';
import { buildProjectMapView, PROJECT_MAP_KINDS } from './project-map.util';
import {
  buildConstellationGraph,
  buildGanttData,
  buildProgressiveTreeGraph,
  buildTimelineFlowGraph,
  CANVAS_DONE_LIMIT,
  connectedKeysOf,
  type ProjectMapFlowColumnNodeData,
  type ProjectMapFlowWorkNodeData,
  selectCanvasItems,
  workNodeIdOf,
} from './project-map-layouts.util';

const TODAY = '2026-12-01';

function buildFixtureView() {
  return buildProjectMapView(
    [projectMapEntryFixture(1, 'Paralegal'), projectMapEntryFixture(2, 'Chamados')],
    { kinds: PROJECT_MAP_KINDS, status: 'all', todayIso: TODAY },
  );
}

describe('project-map-layouts.util', () => {
  // feliz
  it('omits empty columns in Timeline Fluxo, groups done items chronologically and collapses lanes', () => {
    const view = buildFixtureView();
    const graph = buildTimelineFlowGraph(view, {
      statusFilter: 'all',
      collapsedProjectIds: [2],
      selectedKey: null,
      isolatedKey: null,
      criticalOnly: false,
    });

    const columns = graph.nodes
      .filter((node) => node.type === 'column')
      .map((node) => node.data as ProjectMapFlowColumnNodeData);
    expect(columns.length).toBeGreaterThanOrEqual(4);
    expect(columns.every((col) => col.count > 0)).toBe(true);
    expect(columns.map((col) => col.label)).toEqual(
      expect.arrayContaining(['Nov 2026', 'Atrasados', 'Esta semana', 'Próximas entregas']),
    );

    /* Raia recolhida (projeto 2) gera pílulas compactas no lugar dos cartões individuais. */
    const collapsedPills = graph.nodes.filter((node) => node.type === 'collapsedPill');
    expect(collapsedPills.length).toBeGreaterThan(0);
    /* O card do projeto na raia aberta fica compacto (não estica pela altura de vários itens). */
    const openLane = graph.nodes.find((node) => node.id === 'lane::1')!;
    expect(openLane.height).toBe(112);
    expect(graph.edges.some((edge) => edge.id.startsWith('rel::'))).toBe(true);
  });

  // feliz
  it('isolates connected chains and highlights critical items without dropping open work', () => {
    const view = buildFixtureView();
    const allItems = view.clusters.flatMap((cluster) => cluster.items);
    const ticket = allItems.find((item) => item.kind === 'ticket' && item.projectId === 1)!;
    const chain = connectedKeysOf(allItems, ticket.key);

    /* Chamado ↔ Tarefa ↔ Issue ↔ PR fazem parte da mesma cadeia conectada. */
    expect(chain.size).toBe(4);

    const isolated = buildTimelineFlowGraph(view, {
      statusFilter: 'all',
      collapsedProjectIds: [],
      selectedKey: ticket.key,
      isolatedKey: ticket.key,
      criticalOnly: false,
    });
    const workNodes = isolated.nodes.filter((node) => node.type === 'workItem');
    const selectedNode = workNodes.find((node) => node.id === workNodeIdOf(ticket.key))!;
    expect((selectedNode.data as ProjectMapFlowWorkNodeData).isSelected).toBe(true);
    expect((selectedNode.data as ProjectMapFlowWorkNodeData).isDimmed).toBe(false);
    expect(
      workNodes.some((node) => (node.data as ProjectMapFlowWorkNodeData).isDimmed === true),
    ).toBe(true);
  });

  // feliz
  it('builds Progressive Tree expanding only selected projects on demand', () => {
    const view = buildFixtureView();
    const graph = buildProgressiveTreeGraph(view, {
      statusFilter: 'all',
      expandedProjectIds: [1],
      selectedKey: null,
      isolatedKey: null,
    });

    expect(graph.nodes.some((node) => node.id === 'hub::root')).toBe(true);
    const workNodes = graph.nodes.filter((node) => node.type === 'workItem');
    expect(
      workNodes.every((node) => (node.data as ProjectMapFlowWorkNodeData).item.projectId === 1),
    ).toBe(true);
  });

  // feliz
  it('distributes Constellation projects evenly across left and right quadrants with optional cross-links', () => {
    const view = buildFixtureView();
    const withLinks = buildConstellationGraph(view, {
      statusFilter: 'all',
      showCrossLinks: true,
      selectedKey: null,
      isolatedKey: null,
    });
    const withoutLinks = buildConstellationGraph(view, {
      statusFilter: 'all',
      showCrossLinks: false,
      selectedKey: null,
      isolatedKey: null,
    });

    const lanes = withLinks.nodes.filter((node) => node.type === 'lane');
    expect(lanes.some((node) => node.position.x > 0)).toBe(true);
    expect(lanes.some((node) => node.position.x < 0)).toBe(true);
    expect(withLinks.edges.some((edge) => edge.id.startsWith('rel::'))).toBe(true);
    expect(withoutLinks.edges.some((edge) => edge.id.startsWith('rel::'))).toBe(false);
  });

  // feliz
  it('computes Roadmap Gantt with 1m/2m/3m/custom window filtering and duration bars', () => {
    const view = buildFixtureView();
    const oneMonth = buildGanttData(view, { todayIso: TODAY, preset: '1m' });

    expect(oneMonth.rows).toHaveLength(2);
    expect(oneMonth.ticks.length).toBeGreaterThanOrEqual(4);
    expect(oneMonth.todayPct).not.toBeNull();
    expect(oneMonth.datedCount).toBeGreaterThan(0);
    /* A entrega de 18/12 fica fora da janela padrão de 1 mês (centrada em 01/12). */
    expect(oneMonth.outsideWindowCount).toBe(2);

    /* Em 3 meses a entrega de 18/12 entra na linha do tempo. */
    const threeMonths = buildGanttData(view, { todayIso: TODAY, preset: '3m' });
    expect(threeMonths.outsideWindowCount).toBe(0);
    expect(threeMonths.datedCount).toBeGreaterThan(oneMonth.datedCount);

    /* Período personalizado aceita qualquer intervalo, inclusive janelas curtas ou longas. */
    const custom = buildGanttData(view, {
      todayIso: TODAY,
      preset: 'custom',
      customRange: { from: '2026-12-01', to: '2026-12-20' },
    });
    expect(custom.startIso).toBe('2026-12-01');
    expect(custom.endIso).toBe('2026-12-20');

    /* A tarefa com startDate e dueDate diferentes vira barra de duração, não marco pontual. */
    const taskBar = oneMonth.rows[0]!.bars.find((bar) => bar.item.kind === 'task')!;
    expect(taskBar.isMilestone).toBe(false);
    expect(taskBar.widthPct).toBeGreaterThan(3);
  });

  // triste
  it('caps excess completed items on canvas views and returns empty graphs when view has no items', () => {
    const view = buildFixtureView();
    const firstItems = view.clusters[0]!.items;
    const manyDone = Array.from({ length: 12 }, (_, idx) => ({
      ...firstItems[0]!,
      key: `done:${idx}`,
      status: 'done' as const,
    }));
    const budget = selectCanvasItems(manyDone, 'all');
    expect(budget.items).toHaveLength(CANVAS_DONE_LIMIT);
    expect(budget.hiddenDoneCount).toBe(12 - CANVAS_DONE_LIMIT);

    const emptyView = buildProjectMapView([], {
      kinds: PROJECT_MAP_KINDS,
      status: 'all',
      todayIso: TODAY,
    });
    expect(
      buildTimelineFlowGraph(emptyView, {
        statusFilter: 'all',
        collapsedProjectIds: [],
        selectedKey: null,
        isolatedKey: null,
        criticalOnly: false,
      }).nodes,
    ).toEqual([]);
    expect(
      buildProgressiveTreeGraph(emptyView, {
        statusFilter: 'all',
        expandedProjectIds: [],
        selectedKey: null,
        isolatedKey: null,
      }).nodes,
    ).toEqual([]);
    expect(
      buildConstellationGraph(emptyView, {
        statusFilter: 'all',
        showCrossLinks: true,
        selectedKey: null,
        isolatedKey: null,
      }).nodes,
    ).toEqual([]);
    expect(buildGanttData(emptyView, TODAY).rows).toEqual([]);
  });
});
