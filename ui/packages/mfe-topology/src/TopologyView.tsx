import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  ChartSkeleton,
  EmptyState,
  ErrorPanel,
  FreshnessBadge,
  PageHeader,
  Select,
  TableSkeleton,
  TechnicalDetails,
} from '@hummingbird/design-system';
import {
  navigateToHost,
  openHelpDrawer,
  resolveTheme,
  serializeApiError,
  setDataMode,
  useAppDispatch,
  useAppSelector,
  useI18n,
} from '@hummingbird/shell';
import { CmdbDiffTab } from './CmdbDiffTab';
import { TopologyGraph } from './TopologyGraph';
import { fetchCmdbDiff, fetchTopology, type CmdbDiffData, type TopologyGraphData } from './topologyApi';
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

const BabylonTopologyTwin = lazy(() =>
  import('./BabylonTopologyTwin').then((m) => ({ default: m.BabylonTopologyTwin })),
);

const DEMO_TOPOLOGY: TopologyGraphData = {
  nodes: [
    {
      id: 'node-gw-01',
      label: 'edge-gateway-01',
      entity_type: 'gateway',
      external_id: 'prod-core-00001',
      severity: 'warning',
      incident_count: 1,
      attributes: { zone: 'us-east-1a', port: '9443' },
    },
    {
      id: 'node-api-01',
      label: 'checkout-api',
      entity_type: 'service',
      external_id: 'prod-core-00004',
      severity: 'critical',
      incident_count: 2,
      attributes: { tier: 'critical', p99_ms: '2410' },
    },
    {
      id: 'node-db-01',
      label: 'pg-primary-01',
      entity_type: 'database',
      external_id: 'prod-core-00008',
      severity: 'critical',
      incident_count: 1,
      attributes: { engine: 'PostgreSQL 19', connections: '200/200' },
    },
  ],
  edges: [
    {
      id: 'edge-gw-api',
      source: 'node-gw-01',
      target: 'node-api-01',
      relationship_type: 'routes_to',
      label: 'routes_to',
    },
    {
      id: 'edge-api-db',
      source: 'node-api-01',
      target: 'node-db-01',
      relationship_type: 'depends_on',
      label: 'depends_on',
    },
  ],
  incidents: [
    {
      id: 'inc-demo-101',
      title: 'Payment Gateway Latency Spike',
      severity: 'critical',
      status: 'open',
      root_cause_entity_id: 'node-db-01',
      alert_count: 12,
    },
  ],
};

const DEMO_CMDB_DIFF: CmdbDiffData = {
  monitored_missing_from_cmdb: [
    {
      id: 'host-untracked-demo',
      name: 'prod-ephemeral-042',
      entity_type: 'host',
      external_id: 'prod-ephemeral-042',
      ip_address: '10.24.8.42',
    },
  ],
  cmdb_unmonitored: [
    {
      id: 'ci-unmonitored-demo',
      name: 'legacy-batch-09',
      entity_type: 'cmdb_ci',
      cmdb_sys_id: 'sn-ci-4410',
      cmdb_class: 'cmdb_ci_linux_server',
      fqdn: 'legacy-batch-09.corp.local',
    },
  ],
  matched_count: 9998,
};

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
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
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
  const lastFetchedAt = topologyState?.lastFetchedAt ?? null;

  const [rendererMode, setRendererMode] = useState<'2d' | '3d'>('2d');
  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const loadTopology = useCallback(async () => {
    if (dataMode === 'demo') {
      epochRef.current += 1;
      dispatch(setTopologyData({ topology: DEMO_TOPOLOGY, cmdbDiff: DEMO_CMDB_DIFF }));
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    epochRef.current += 1;
    const currentEpoch = epochRef.current;

    dispatch(setTopologyLoading(true));
    try {
      const [graphData, diffData] = await Promise.all([
        fetchTopology(token, controller.signal),
        fetchCmdbDiff(token, controller.signal),
      ]);
      if (!controller.signal.aborted && currentEpoch === epochRef.current) {
        dispatch(setTopologyData({ topology: graphData, cmdbDiff: diffData }));
      }
    } catch (err) {
      if (!controller.signal.aborted && currentEpoch === epochRef.current) {
        dispatch(setTopologyError(serializeApiError(err)));
      }
    }
  }, [dataMode, dispatch, token]);

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode !== 'demo' && prevMode === 'demo') {
      dispatch(
        setTopologyData({
          topology: { nodes: [], edges: [], incidents: [] },
          cmdbDiff: {
            monitored_missing_from_cmdb: [],
            cmdb_unmonitored: [],
            matched_count: 0,
          },
        }),
      );
    }

    void loadTopology();
    return () => {
      abortRef.current?.abort();
    };
  }, [dataMode, activeTenantId, dispatch, loadTopology]);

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
      <PageHeader
        title={t('nav.serviceMap')}
        description={`${t('pages.serviceMap.description')} · ${topology.nodes.length} entities · ${topology.edges.length} relationships · ${topology.incidents.length} active incidents`}
        secondaryControls={<FreshnessBadge updatedAt={lastFetchedAt} hasError={Boolean(error)} />}
        helpTo="/help/glossary"
        onInContextHelpClick={() => dispatch(openHelpDrawer('topology'))}
      />

      <Card>
        <div {...stylex.props(topologyStyles.toolbar)}>
          <div {...stylex.props(topologyStyles.controls)}>
            <div role="tablist" aria-label="Service Map views" {...stylex.props(topologyStyles.tabBar)}>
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
                {t('nav.serviceMap')}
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
                {t('common.inventoryCheck')}
              </button>
            </div>

            {activeTab === 'map' && (
              <>
                <div
                  role="group"
                  aria-label="Map renderer"
                  {...stylex.props(topologyStyles.rendererGroup)}
                >
                  <button
                    type="button"
                    aria-pressed={rendererMode === '2d'}
                    onClick={() => setRendererMode('2d')}
                    {...stylex.props(
                      topologyStyles.rendererBtn,
                      rendererMode === '2d' && topologyStyles.rendererBtnActive,
                    )}
                  >
                    2D Map
                  </button>
                  <button
                    type="button"
                    aria-pressed={rendererMode === '3d'}
                    onClick={() => setRendererMode('3d')}
                    {...stylex.props(
                      topologyStyles.rendererBtn,
                      rendererMode === '3d' && topologyStyles.rendererBtnActive,
                    )}
                  >
                    3D Service Twin
                  </button>
                </div>

                {rendererMode === '2d' && (
                  <Select
                    aria-label="Graph layout"
                    value={layoutName}
                    onChange={(e) => dispatch(setLayoutName(e.target.value as TopologyLayoutName))}
                  >
                    <option value="cose">Auto layout</option>
                    <option value="breadthfirst">Hierarchy layout</option>
                  </Select>
                )}
              </>
            )}
          </div>
        </div>
      </Card>

      {error && (
        <ErrorPanel
          error={error}
          onRetry={() => void loadTopology()}
          context={t('nav.serviceMap')}
        />
      )}

      {loading ? (
        activeTab === 'map' ? (
          <ChartSkeleton />
        ) : (
          <TableSkeleton rows={5} label="Loading inventory check" />
        )
      ) : activeTab === 'cmdb-diff' ? (
        <CmdbDiffTab cmdbDiff={cmdbDiff} onViewHostMetrics={handleViewHostMetrics} />
      ) : topology.nodes.length === 0 ? (
        <Card>
          <EmptyState
            icon="topology"
            title={t('emptyStates.topology.title')}
            description={t('emptyStates.topology.description')}
            primaryAction={
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  window.location.hash = '#/integrations';
                }}
              >
                Connect your CMDB
              </Button>
            }
            secondaryAction={
              <Button type="button" onClick={() => dispatch(openHelpDrawer('topology'))}>
                {t('emptyStates.topology.secondaryAction')}
              </Button>
            }
            sampleAction={
              dataMode !== 'demo' ? (
                <Button type="button" onClick={() => dispatch(setDataMode('demo'))}>
                  {t('emptyStates.topology.sampleAction')}
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div
          {...stylex.props(
            topologyStyles.workspace,
            hasDrawer && topologyStyles.workspaceWithDrawer,
          )}
        >
          <Card>
            {rendererMode === '2d' ? (
              <TopologyGraph
                nodes={topology.nodes}
                edges={topology.edges}
                layoutName={layoutName}
                theme={resolvedTheme}
                selectedNodeId={selectedNodeId}
                onSelectNode={(id) => dispatch(setSelectedNodeId(id))}
                onSelectEdge={(id) => dispatch(setSelectedEdgeId(id))}
              />
            ) : (
              <Suspense fallback={<ChartSkeleton />}>
                <BabylonTopologyTwin
                  nodes={topology.nodes}
                  edges={topology.edges}
                  theme={resolvedTheme}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={(id) => dispatch(setSelectedNodeId(id))}
                  onSelectEdge={(id) => dispatch(setSelectedEdgeId(id))}
                />
              </Suspense>
            )}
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

      <TechnicalDetails
        summary={t('common.showTechnicalDetails')}
        hideSummary={t('common.hideTechnicalDetails')}
      >
        <div>
          Graph Engine: Cytoscape.js (2D) · Layout: {layoutName === 'cose' ? 'Force-directed (COSE)' : 'Hierarchy (Breadthfirst)'} · 3D Renderer: Babylon.js
        </div>
      </TechnicalDetails>
    </div>
  );
}
