import { useEffect, useMemo } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  ChartSkeleton,
  EmptyState,
  Select,
  TableSkeleton,
} from '@hummingbird/design-system';
import {
  navigateToHost,
  resolveTheme,
  useAppDispatch,
  useAppSelector,
} from '@hummingbird/shell';
import { CmdbDiffTab } from './CmdbDiffTab';
import { TopologyGraph } from './TopologyGraph';
import { fetchCmdbDiff, fetchTopology } from './topologyApi';
import {
  clearSelection,
  setActiveTab,
  setLayoutName,
  setSelectedEdgeId,
  setSelectedNodeId,
  setTopologyData,
  setTopologyError,
  setTopologyLoading,
  type TopologyLayoutName,
} from './topologySlice';
import { topologyStyles } from './topology.stylex';

function severityTone(severity?: string): 'ok' | 'warn' | 'crit' | 'neutral' {
  if (severity === 'critical') {
    return 'crit';
  }
  if (severity === 'warning') {
    return 'warn';
  }
  if (severity === 'ok' || severity === 'info') {
    return 'ok';
  }
  return 'neutral';
}

export function TopologyView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const themeMode = useAppSelector((s) => s.uiShell.themeMode);
  const systemTheme = useAppSelector((s) => s.uiShell.systemTheme);
  const resolvedTheme = resolveTheme(themeMode, systemTheme);

  const topologyState = useAppSelector((s) => s.topology);
  const topology = topologyState?.topology ?? { nodes: [], edges: [], incidents: [] };
  const cmdbDiff = topologyState?.cmdbDiff ?? {
    monitored_missing_from_cmdb: [],
    cmdb_unmonitored: [],
    matched_count: 0,
  };
  const activeTab = topologyState?.activeTab ?? 'map';
  const selectedNodeId = topologyState?.selectedNodeId ?? null;
  const selectedEdgeId = topologyState?.selectedEdgeId ?? null;
  const layoutName = topologyState?.layoutName ?? 'cose';
  const loading = topologyState?.loading ?? true;
  const error = topologyState?.error ?? null;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      dispatch(setTopologyLoading(true));
      try {
        const [graphData, diffData] = await Promise.all([
          fetchTopology(token, controller.signal),
          fetchCmdbDiff(token, controller.signal),
        ]);
        if (active && !controller.signal.aborted) {
          dispatch(setTopologyData({ topology: graphData, cmdbDiff: diffData }));
        }
      } catch (err) {
        if (active && !controller.signal.aborted) {
          dispatch(
            setTopologyError(err instanceof Error ? err.message : 'Failed to load topology'),
          );
        }
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [dispatch, token]);

  const selectedNode = useMemo(
    () => topology.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [topology.nodes, selectedNodeId],
  );

  const selectedEdge = useMemo(
    () => topology.edges.find((e) => e.id === selectedEdgeId) ?? null,
    [topology.edges, selectedEdgeId],
  );

  const handleViewHostMetrics = (hostId: string) => {
    dispatch(navigateToHost({ hostId, route: 'metrics' }));
    window.location.hash = '#/metrics';
  };

  const hasDrawer = activeTab === 'map' && (selectedNode !== null || selectedEdge !== null);

  return (
    <div {...stylex.props(topologyStyles.stack)}>
      <Card>
        <div {...stylex.props(topologyStyles.toolbar)}>
          <div {...stylex.props(topologyStyles.titleGroup)}>
            <h2 {...stylex.props(topologyStyles.title)}>Unified Topology & CMDB</h2>
            <p {...stylex.props(topologyStyles.subtitle)}>
              {topology.nodes.length} entities · {topology.edges.length} relationships ·{' '}
              {topology.incidents.length} active incidents
            </p>
          </div>

          <div {...stylex.props(topologyStyles.controls)}>
            <div role="tablist" aria-label="Topology views" {...stylex.props(topologyStyles.tabBar)}>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'map'}
                onClick={() => dispatch(setActiveTab('map'))}
                {...stylex.props(
                  topologyStyles.tabBtn,
                  activeTab === 'map' && topologyStyles.tabBtnActive,
                )}
              >
                Topology Map
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'cmdb-diff'}
                onClick={() => dispatch(setActiveTab('cmdb-diff'))}
                {...stylex.props(
                  topologyStyles.tabBtn,
                  activeTab === 'cmdb-diff' && topologyStyles.tabBtnActive,
                )}
              >
                CMDB Accuracy Diff
              </button>
            </div>

            {activeTab === 'map' && (
              <Select
                aria-label="Graph layout"
                value={layoutName}
                onChange={(e) => dispatch(setLayoutName(e.target.value as TopologyLayoutName))}
              >
                <option value="cose">Force (COSE)</option>
                <option value="breadthfirst">Hierarchy (Breadthfirst)</option>
              </Select>
            )}
          </div>
        </div>
      </Card>

      {error && (
        <div role="alert" {...stylex.props(topologyStyles.errorBanner)}>
          {error}
        </div>
      )}

      {loading ? (
        activeTab === 'map' ? (
          <ChartSkeleton label="Loading topology map" />
        ) : (
          <TableSkeleton rows={5} label="Loading CMDB accuracy diff" />
        )
      ) : activeTab === 'cmdb-diff' ? (
        <CmdbDiffTab cmdbDiff={cmdbDiff} onViewHostMetrics={handleViewHostMetrics} />
      ) : topology.nodes.length === 0 ? (
        <Card>
          <EmptyState message="No topology entities discovered yet." />
        </Card>
      ) : (
        <div
          {...stylex.props(
            topologyStyles.workspace,
            hasDrawer && topologyStyles.workspaceWithDrawer,
          )}
        >
          <Card>
            <TopologyGraph
              nodes={topology.nodes}
              edges={topology.edges}
              layoutName={layoutName}
              theme={resolvedTheme}
              selectedNodeId={selectedNodeId}
              onSelectNode={(id) => dispatch(setSelectedNodeId(id))}
              onSelectEdge={(id) => dispatch(setSelectedEdgeId(id))}
            />
          </Card>

          {selectedNode && (
            <aside
              aria-label="Entity inspector"
              data-testid="topology-inspector"
              {...stylex.props(topologyStyles.drawer)}
            >
              <div {...stylex.props(topologyStyles.drawerHeader)}>
                <h3 {...stylex.props(topologyStyles.drawerTitle)}>{selectedNode.label}</h3>
                <Button type="button" onClick={() => dispatch(clearSelection())}>
                  Close
                </Button>
              </div>

              <div {...stylex.props(topologyStyles.summaryRow)}>
                <Badge tone={severityTone(selectedNode.severity)}>
                  {selectedNode.severity ?? 'ok'}
                </Badge>
                <Badge tone="neutral">{selectedNode.entity_type}</Badge>
              </div>

              <ul {...stylex.props(topologyStyles.metaList)}>
                <li {...stylex.props(topologyStyles.metaRow)}>
                  <span {...stylex.props(topologyStyles.metaKey)}>ID</span>
                  <span {...stylex.props(topologyStyles.metaVal)}>{selectedNode.id}</span>
                </li>
                {selectedNode.external_id && (
                  <li {...stylex.props(topologyStyles.metaRow)}>
                    <span {...stylex.props(topologyStyles.metaKey)}>External ID</span>
                    <span {...stylex.props(topologyStyles.metaVal)}>
                      {selectedNode.external_id}
                    </span>
                  </li>
                )}
                <li {...stylex.props(topologyStyles.metaRow)}>
                  <span {...stylex.props(topologyStyles.metaKey)}>Active Incidents</span>
                  <span {...stylex.props(topologyStyles.metaVal)}>
                    {selectedNode.incident_count ?? 0}
                  </span>
                </li>
                {selectedNode.attributes &&
                  Object.entries(selectedNode.attributes).map(([key, val]) => (
                    <li key={key} {...stylex.props(topologyStyles.metaRow)}>
                      <span {...stylex.props(topologyStyles.metaKey)}>{key}</span>
                      <span {...stylex.props(topologyStyles.metaVal)}>{String(val ?? '')}</span>
                    </li>
                  ))}
              </ul>

              <Button
                type="button"
                variant="primary"
                onClick={() =>
                  handleViewHostMetrics(selectedNode.external_id || selectedNode.label)
                }
              >
                View Host Metrics
              </Button>
            </aside>
          )}

          {!selectedNode && selectedEdge && (
            <aside
              aria-label="Relationship inspector"
              data-testid="topology-inspector"
              {...stylex.props(topologyStyles.drawer)}
            >
              <div {...stylex.props(topologyStyles.drawerHeader)}>
                <h3 {...stylex.props(topologyStyles.drawerTitle)}>
                  {selectedEdge.label ?? selectedEdge.relationship_type}
                </h3>
                <Button type="button" onClick={() => dispatch(clearSelection())}>
                  Close
                </Button>
              </div>

              <ul {...stylex.props(topologyStyles.metaList)}>
                <li {...stylex.props(topologyStyles.metaRow)}>
                  <span {...stylex.props(topologyStyles.metaKey)}>Type</span>
                  <span {...stylex.props(topologyStyles.metaVal)}>
                    {selectedEdge.relationship_type}
                  </span>
                </li>
                <li {...stylex.props(topologyStyles.metaRow)}>
                  <span {...stylex.props(topologyStyles.metaKey)}>Source</span>
                  <span {...stylex.props(topologyStyles.metaVal)}>{selectedEdge.source}</span>
                </li>
                <li {...stylex.props(topologyStyles.metaRow)}>
                  <span {...stylex.props(topologyStyles.metaKey)}>Target</span>
                  <span {...stylex.props(topologyStyles.metaVal)}>{selectedEdge.target}</span>
                </li>
              </ul>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
