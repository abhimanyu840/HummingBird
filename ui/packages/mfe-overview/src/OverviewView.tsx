import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  CardListSkeleton,
  ChartSkeleton,
  Drawer,
  KpiSparkCard,
  StatusPill,
  type StatusPillTone,
} from '@hummingbird/design-system';
import {
  fetchOverview,
  resolveTheme,
  setRoute,
  setWallboardActive,
  useAppDispatch,
  useAppSelector,
  type OverviewResponse,
  type SubsystemStatus,
} from '@hummingbird/shell';
import { overviewStyles } from './overview.stylex';
import {
  DEMO_OVERVIEW,
  deriveFleetClusters,
  type FleetClusterNode,
} from './overviewFixtures';

const BabylonFleetTwin = lazy(() =>
  import('./BabylonFleetTwin').then((m) => ({ default: m.BabylonFleetTwin })),
);

function statusTone(status: SubsystemStatus | FleetClusterNode['health']): StatusPillTone {
  if (status === 'healthy') return 'ok';
  if (status === 'degraded') return 'warn';
  if (status === 'critical' || status === 'error') return 'crit';
  return 'neutral';
}

export function OverviewView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const themeMode = useAppSelector((s) => s.uiShell.themeMode);
  const systemTheme = useAppSelector((s) => s.uiShell.systemTheme);
  const resolvedTheme = resolveTheme(themeMode, systemTheme);

  const [overview, setOverview] = useState<OverviewResponse | null>(
    dataMode === 'demo' ? DEMO_OVERVIEW : null,
  );
  const [loading, setLoading] = useState<boolean>(dataMode !== 'demo');
  const [error, setError] = useState<string | null>(null);
  const [selectedCluster, setSelectedCluster] = useState<FleetClusterNode | null>(null);

  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode === 'demo') {
      epochRef.current += 1;
      setOverview(DEMO_OVERVIEW);
      setLoading(false);
      setError(null);
      setSelectedCluster(null);
      return;
    }

    if (prevMode === 'demo') {
      setOverview(null);
      setSelectedCluster(null);
    }

    epochRef.current += 1;
    const currentEpoch = epochRef.current;
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchOverview(token, controller.signal);
        if (!controller.signal.aborted && currentEpoch === epochRef.current) {
          setOverview(data);
          setLoading(false);
        }
      } catch (err) {
        if (!controller.signal.aborted && currentEpoch === epochRef.current) {
          setError(err instanceof Error ? err.message : 'Failed to load command center overview');
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      controller.abort();
    };
  }, [dataMode, activeTenantId, token]);

  const clusters = useMemo(
    () => (overview ? deriveFleetClusters(overview) : []),
    [overview],
  );

  const handleLaunchWallboard = () => {
    dispatch(setWallboardActive(true));
  };

  const handleViewHosts = () => {
    setSelectedCluster(null);
    dispatch(setRoute('hosts'));
    window.location.hash = '#/hosts';
  };

  if (loading && !overview) {
    return (
      <div {...stylex.props(overviewStyles.stack)}>
        <CardListSkeleton cards={4} label="Loading command center" />
      </div>
    );
  }

  const data = overview ?? DEMO_OVERVIEW;
  const noisePct = Math.round(data.noise_reduction_ratio * 100);

  return (
    <div {...stylex.props(overviewStyles.stack)}>
      <Card>
        <div {...stylex.props(overviewStyles.headerCard)}>
          <div {...stylex.props(overviewStyles.titleGroup)}>
            <h2 {...stylex.props(overviewStyles.title)}>Command Center</h2>
            <p {...stylex.props(overviewStyles.subtitle)}>
              Tenant: {data.tenant_id || activeTenantId} · {data.active_hosts.toLocaleString()}{' '}
              active hosts ({data.agent_hosts.toLocaleString()} agent /{' '}
              {data.agentless_hosts.toLocaleString()} agentless)
            </p>
          </div>
          <div {...stylex.props(overviewStyles.controls)}>
            <Badge tone={dataMode === 'demo' ? 'warn' : 'ok'}>
              {dataMode === 'demo' ? 'Pitch Demo' : 'Live API'}
            </Badge>
            <Button
              type="button"
              variant="primary"
              onClick={handleLaunchWallboard}
            >
              Launch NOC Wallboard
            </Button>
          </div>
        </div>
      </Card>

      {error && (
        <div role="alert" {...stylex.props(overviewStyles.errorBanner)}>
          {error}
        </div>
      )}

      <div {...stylex.props(overviewStyles.kpiGrid)}>
        <KpiSparkCard
          label="Active Hosts"
          value={data.active_hosts.toLocaleString()}
          delta={`${data.agent_hosts} agent`}
          deltaTone="ok"
          icon="hosts"
          sparkline={[
            Math.max(1, data.active_hosts - 18),
            Math.max(1, data.active_hosts - 12),
            Math.max(1, data.active_hosts - 6),
            data.active_hosts,
          ]}
          sparklineTone="accent"
        />
        <KpiSparkCard
          label="Ingestion Rate"
          value={Math.round(data.metrics_per_sec).toLocaleString()}
          unit="metrics/s"
          delta="Gorilla+ZSTD"
          deltaTone="ok"
          icon="metrics"
          sparkline={[
            Math.round(data.metrics_per_sec * 0.88),
            Math.round(data.metrics_per_sec * 0.94),
            Math.round(data.metrics_per_sec * 0.97),
            Math.round(data.metrics_per_sec),
          ]}
          sparklineTone="ok"
        />
        <KpiSparkCard
          label="Open Incidents"
          value={data.open_incidents}
          delta={`${data.alerts_total} alerts`}
          deltaTone={data.open_incidents > 0 ? 'crit' : 'ok'}
          icon="incidents"
          sparkline={[
            data.open_incidents + 2,
            data.open_incidents + 1,
            data.open_incidents,
            data.open_incidents,
          ]}
          sparklineTone={data.open_incidents > 0 ? 'crit' : 'ok'}
        />
        <KpiSparkCard
          label="Noise Reduction"
          value={`${noisePct}%`}
          delta="Deterministic RCA"
          deltaTone="ok"
          icon="topology"
          sparkline={[Math.max(50, noisePct - 6), Math.max(55, noisePct - 3), noisePct, noisePct]}
          sparklineTone="accent"
        />
      </div>

      <Card>
        <div {...stylex.props(overviewStyles.twinCard)}>
          <div {...stylex.props(overviewStyles.twinHeader)}>
            <div {...stylex.props(overviewStyles.titleGroup)}>
              <h3 {...stylex.props(overviewStyles.sectionTitle)}>Fleet Cluster Twin</h3>
              <p {...stylex.props(overviewStyles.subtitle)}>
                Interactive 3D rack health across {clusters.length} fleet clusters · click a rack to
                inspect
              </p>
            </div>
            <Badge tone="neutral">{clusters.length} Clusters</Badge>
          </div>
          <Suspense fallback={<ChartSkeleton />}>
            <BabylonFleetTwin
              clusters={clusters}
              theme={resolvedTheme}
              selectedClusterId={selectedCluster?.id ?? null}
              onSelectCluster={setSelectedCluster}
            />
          </Suspense>
        </div>
      </Card>

      <div {...stylex.props(overviewStyles.panelGrid)}>
        <Card>
          <div {...stylex.props(overviewStyles.panelBody)}>
            <h3 {...stylex.props(overviewStyles.sectionTitle)}>Data Sources &amp; Connectors</h3>
            {data.data_sources.map((ds) => (
              <div key={ds.id} {...stylex.props(overviewStyles.summaryRow)}>
                <div>
                  <div {...stylex.props(overviewStyles.summaryLabel)}>{ds.name}</div>
                  <div {...stylex.props(overviewStyles.summarySub)}>
                    {ds.kind}
                    {ds.latency_ms != null ? ` · ${ds.latency_ms} ms` : ''}
                  </div>
                </div>
                <StatusPill tone={statusTone(ds.status)} label={ds.status} />
              </div>
            ))}
            {data.connectors.map((conn) => (
              <div key={conn.id} {...stylex.props(overviewStyles.summaryRow)}>
                <div>
                  <div {...stylex.props(overviewStyles.summaryLabel)}>{conn.name}</div>
                  <div {...stylex.props(overviewStyles.summarySub)}>
                    {conn.kind} · {conn.enabled ? 'enabled' : 'disabled'}
                  </div>
                </div>
                <StatusPill tone={statusTone(conn.status)} label={conn.status} />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <div {...stylex.props(overviewStyles.panelBody)}>
            <h3 {...stylex.props(overviewStyles.sectionTitle)}>
              Private AI &amp; Agent Footprint
            </h3>
            <div {...stylex.props(overviewStyles.summaryRow)}>
              <div>
                <div {...stylex.props(overviewStyles.summaryLabel)}>
                  {data.ai_engine.provider} ({data.ai_engine.model_name})
                </div>
                <div {...stylex.props(overviewStyles.summarySub)}>
                  PII Masking: {data.ai_engine.pii_masking_enabled ? 'on' : 'off'} · RAG:{' '}
                  {data.ai_engine.rag_enabled ? 'on' : 'off'}
                </div>
              </div>
              <StatusPill tone={statusTone(data.ai_engine.status)} label={data.ai_engine.status} />
            </div>
            <div {...stylex.props(overviewStyles.summaryRow)}>
              <div {...stylex.props(overviewStyles.summaryLabel)}>Enrolled Rust Agents</div>
              <div {...stylex.props(overviewStyles.summarySub)}>
                {data.agent_footprint.enrolled_agents.toLocaleString()}
              </div>
            </div>
            <div {...stylex.props(overviewStyles.summaryRow)}>
              <div {...stylex.props(overviewStyles.summaryLabel)}>Release Binary Footprint</div>
              <div {...stylex.props(overviewStyles.summarySub)}>
                {data.agent_footprint.max_binary_mb.toFixed(2)} MiB
              </div>
            </div>
            <div {...stylex.props(overviewStyles.summaryRow)}>
              <div {...stylex.props(overviewStyles.summaryLabel)}>Idle Agent RSS</div>
              <div {...stylex.props(overviewStyles.summarySub)}>
                {data.agent_footprint.max_rss_mb.toFixed(2)} MiB
              </div>
            </div>
          </div>
        </Card>
      </div>

      <Drawer
        open={Boolean(selectedCluster)}
        onClose={() => setSelectedCluster(null)}
        title={selectedCluster ? selectedCluster.name : 'Cluster Inspector'}
        description={selectedCluster ? `Region: ${selectedCluster.region}` : undefined}
      >
        {selectedCluster && (
          <div>
            <ul {...stylex.props(overviewStyles.drawerMeta)}>
              <li {...stylex.props(overviewStyles.metaRow)}>
                <span {...stylex.props(overviewStyles.metaKey)}>Health</span>
                <span {...stylex.props(overviewStyles.metaVal)}>
                  <StatusPill
                    tone={statusTone(selectedCluster.health)}
                    label={selectedCluster.health}
                  />
                </span>
              </li>
              <li {...stylex.props(overviewStyles.metaRow)}>
                <span {...stylex.props(overviewStyles.metaKey)}>Region</span>
                <span {...stylex.props(overviewStyles.metaVal)}>{selectedCluster.region}</span>
              </li>
              <li {...stylex.props(overviewStyles.metaRow)}>
                <span {...stylex.props(overviewStyles.metaKey)}>Active Hosts</span>
                <span {...stylex.props(overviewStyles.metaVal)}>
                  {selectedCluster.hosts.toLocaleString()} ({selectedCluster.agentHosts} agent /{' '}
                  {selectedCluster.agentlessHosts} agentless)
                </span>
              </li>
              <li {...stylex.props(overviewStyles.metaRow)}>
                <span {...stylex.props(overviewStyles.metaKey)}>Metrics / sec</span>
                <span {...stylex.props(overviewStyles.metaVal)}>
                  {selectedCluster.metricsPerSec.toLocaleString()}
                </span>
              </li>
              <li {...stylex.props(overviewStyles.metaRow)}>
                <span {...stylex.props(overviewStyles.metaKey)}>Open Incidents</span>
                <span {...stylex.props(overviewStyles.metaVal)}>
                  {selectedCluster.openIncidents}
                </span>
              </li>
              <li {...stylex.props(overviewStyles.metaRow)}>
                <span {...stylex.props(overviewStyles.metaKey)}>CPU / Memory</span>
                <span {...stylex.props(overviewStyles.metaVal)}>
                  {selectedCluster.cpuPct.toFixed(1)}% / {selectedCluster.memoryPct.toFixed(1)}%
                </span>
              </li>
            </ul>
            <div {...stylex.props(overviewStyles.drawerActions)}>
              <Button type="button" variant="primary" onClick={handleViewHosts}>
                View Host Inventory
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSelectedCluster(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
