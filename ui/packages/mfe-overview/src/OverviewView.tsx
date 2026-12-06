import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  CardListSkeleton,
  ChartSkeleton,
  Drawer,
  EmptyState,
  ErrorPanel,
  FreshnessBadge,
  KpiSparkCard,
  PageHeader,
  StatusPill,
  TechnicalDetails,
  type StatusPillTone,
} from '@hummingbird/design-system';
import {
  dismissChecklist,
  fetchOverview,
  openHelpDrawer,
  resolveTheme,
  serializeApiError,
  setRoute,
  setWallboardActive,
  useAlertSummary,
  useAppDispatch,
  useAppSelector,
  useFleetSummary,
  useI18n,
  useProblemSummary,
  type OverviewResponse,
  type SerializedApiError,
  type SubsystemStatus,
} from '@hummingbird/shell';
import { SetupChecklistCard } from './components/SetupChecklistCard';
import { WelcomeCard } from './components/WelcomeCard';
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
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const role = useAppSelector((s) => s.auth.role);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const themeMode = useAppSelector((s) => s.uiShell.themeMode);
  const systemTheme = useAppSelector((s) => s.uiShell.systemTheme);
  const welcomeDismissed = useAppSelector((s) => s.uiShell.welcomeDismissed);
  const checklistDismissed = useAppSelector((s) => s.uiShell.checklistDismissed);
  const resolvedTheme = resolveTheme(themeMode, systemTheme);

  const fleetSummary = useFleetSummary();
  const problemSummary = useProblemSummary();
  const alertSummary = useAlertSummary();

  const [overview, setOverview] = useState<OverviewResponse | null>(
    dataMode === 'demo' ? DEMO_OVERVIEW : null,
  );
  const [loading, setLoading] = useState<boolean>(dataMode !== 'demo');
  const [error, setError] = useState<SerializedApiError | string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null);
  const [selectedCluster, setSelectedCluster] = useState<FleetClusterNode | null>(null);

  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      if (dataMode === 'demo') {
        epochRef.current += 1;
        setOverview(DEMO_OVERVIEW);
        setLoading(false);
        setError(null);
        setLastFetchedAt(null);
        setSelectedCluster(null);
        return;
      }

      epochRef.current += 1;
      const currentEpoch = epochRef.current;
      setLoading(true);
      setError(null);
      try {
        const data = await fetchOverview(token, signal);
        if (!signal?.aborted && currentEpoch === epochRef.current) {
          setOverview(data);
          setLastFetchedAt(Date.now());
          setLoading(false);
        }
      } catch (err) {
        if (!signal?.aborted && currentEpoch === epochRef.current) {
          setError(serializeApiError(err));
          setLoading(false);
        }
      }
    },
    [dataMode, token],
  );

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode === 'live' && prevMode === 'demo') {
      setOverview(null);
      setLastFetchedAt(null);
      setSelectedCluster(null);
    }

    const controller = new AbortController();
    void reload(controller.signal);
    return () => {
      controller.abort();
    };
  }, [dataMode, activeTenantId, reload]);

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
        <CardListSkeleton cards={4} label="Loading home overview" />
      </div>
    );
  }

  if (dataMode === 'live' && error && !overview) {
    return (
      <div {...stylex.props(overviewStyles.stack)}>
        <PageHeader
          title={t('nav.home')}
          description={`${t('pages.home.description')} · ${t('common.workspace')}: ${activeTenantId}`}
          secondaryControls={<FreshnessBadge updatedAt={lastFetchedAt} hasError={true} />}
          primaryAction={
            <Button type="button" variant="primary" onClick={handleLaunchWallboard}>
              {t('common.wallboard')}
            </Button>
          }
          helpTo="/help/scope"
          inContextHelpLabel={t('inContextHelp.quickHelpLabel')}
          onInContextHelpClick={() => dispatch(openHelpDrawer('home'))}
        />
        <ErrorPanel error={error} onRetry={() => void reload()} context={t('nav.home')} />
      </div>
    );
  }

  if (!overview) {
    return (
      <div {...stylex.props(overviewStyles.stack)}>
        <Card>
          <EmptyState message="No home overview data available." />
        </Card>
      </div>
    );
  }

  const data = overview;
  const activeHosts =
    fleetSummary.lastFetchedAt !== null ? fleetSummary.activeHosts : data.active_hosts;
  const agentHosts =
    fleetSummary.lastFetchedAt !== null ? fleetSummary.agentHosts : data.agent_hosts;
  const agentlessHosts =
    fleetSummary.lastFetchedAt !== null ? fleetSummary.agentlessHosts : data.agentless_hosts;
  const metricsPerSec =
    fleetSummary.lastFetchedAt !== null ? fleetSummary.metricsPerSec : data.metrics_per_sec;
  const openIncidents =
    problemSummary.lastFetchedAt !== null ? problemSummary.openCount : data.open_incidents;
  const alertsTotal =
    alertSummary.lastFetchedAt !== null ? alertSummary.totalEvents : data.alerts_total;
  const noisePct = Math.round(data.noise_reduction_ratio * 100);
  const onlineHosts =
    fleetSummary.lastFetchedAt !== null
      ? fleetSummary.onlineHosts
      : (data.online_hosts ?? activeHosts);
  const staleHosts =
    fleetSummary.lastFetchedAt !== null ? fleetSummary.staleHosts : (data.stale_hosts ?? 0);
  const offlineHosts =
    fleetSummary.lastFetchedAt !== null
      ? fleetSummary.offlineHosts
      : (data.offline_hosts ?? 0);
  const attentionHosts = staleHosts + offlineHosts;
  const firingRules =
    alertSummary.lastFetchedAt !== null
      ? alertSummary.firingCount
      : (data.firing_rules ?? 0);
  const normalizedRole = role.toLowerCase();

  return (
    <div {...stylex.props(overviewStyles.stack)}>
      <PageHeader
        title={t('nav.home')}
        description={`${t('pages.home.description')} · ${t('common.workspace')}: ${data.tenant_id || activeTenantId} · ${activeHosts.toLocaleString()} active hosts (${agentHosts.toLocaleString()} agent / ${agentlessHosts.toLocaleString()} ${t('common.remoteMonitoring').toLowerCase()})`}
        secondaryControls={
          dataMode === 'demo' ? (
            <Badge tone="warn">Pitch Demo</Badge>
          ) : (
            <FreshnessBadge updatedAt={lastFetchedAt} hasError={Boolean(error)} />
          )
        }
        primaryAction={
          <Button type="button" variant="primary" onClick={handleLaunchWallboard}>
            {t('common.wallboard')}
          </Button>
        }
        helpTo="/help/scope"
        inContextHelpLabel={t('inContextHelp.quickHelpLabel')}
        onInContextHelpClick={() => dispatch(openHelpDrawer('home'))}
      />

      {error && (
        <ErrorPanel error={error} onRetry={() => void reload()} context={t('nav.home')} />
      )}

      {!welcomeDismissed && <WelcomeCard />}

      {overview !== null && !loading && normalizedRole === 'admin' && !checklistDismissed && (
        <SetupChecklistCard
          overview={data}
          dataMode={dataMode}
          token={token}
          onDismiss={() => dispatch(dismissChecklist())}
        />
      )}

      {overview !== null && !loading && normalizedRole === 'operator' && (
        <Card>
          <section
            aria-label="Needs Attention"
            data-testid="role-focus-operator"
            {...stylex.props(overviewStyles.panelBody)}
          >
            <div {...stylex.props(overviewStyles.twinHeader)}>
              <div {...stylex.props(overviewStyles.titleGroup)}>
                <h3 {...stylex.props(overviewStyles.sectionTitle)}>Needs Attention</h3>
                <p {...stylex.props(overviewStyles.subtitle)}>
                  {t('onboarding.roles.operatorHeading')}
                </p>
              </div>
              <Badge tone={openIncidents > 0 || firingRules > 0 ? 'warn' : 'ok'}>
                {openIncidents + firingRules} active
              </Badge>
            </div>
            <div {...stylex.props(overviewStyles.summaryRow)}>
              <div {...stylex.props(overviewStyles.summaryLabel)}>
                Open problems: {openIncidents}
              </div>
              <a href="#/problems" {...stylex.props(overviewStyles.subtitle)}>
                View Problems
              </a>
            </div>
            <div {...stylex.props(overviewStyles.summaryRow)}>
              <div {...stylex.props(overviewStyles.summaryLabel)}>
                Firing alert rules: {firingRules}
              </div>
              <a href="#/alert-rules" {...stylex.props(overviewStyles.subtitle)}>
                View Alert Rules
              </a>
            </div>
            <div {...stylex.props(overviewStyles.summaryRow)}>
              <div {...stylex.props(overviewStyles.summaryLabel)}>
                Stale or offline hosts: {attentionHosts}
              </div>
              <a href="#/servers" {...stylex.props(overviewStyles.subtitle)}>
                View Servers &amp; Devices
              </a>
            </div>
          </section>
        </Card>
      )}

      {overview !== null &&
        !loading &&
        normalizedRole !== 'admin' &&
        normalizedRole !== 'operator' && (
          <Card>
            <section
              aria-label="Workspace Health Summary"
              data-testid="role-focus-viewer"
              {...stylex.props(overviewStyles.panelBody)}
            >
              <div {...stylex.props(overviewStyles.twinHeader)}>
                <div {...stylex.props(overviewStyles.titleGroup)}>
                  <h3 {...stylex.props(overviewStyles.sectionTitle)}>Workspace Health Summary</h3>
                  <p {...stylex.props(overviewStyles.subtitle)}>
                    {t('onboarding.roles.viewerHeading')} · Read-only overview
                  </p>
                </div>
                <StatusPill
                  tone={openIncidents > 0 ? 'warn' : 'ok'}
                  label={openIncidents > 0 ? 'attention needed' : 'healthy'}
                />
              </div>
              <div {...stylex.props(overviewStyles.summaryRow)}>
                <div {...stylex.props(overviewStyles.summaryLabel)}>Online hosts</div>
                <div {...stylex.props(overviewStyles.summarySub)}>
                  {onlineHosts.toLocaleString()} / {activeHosts.toLocaleString()}
                </div>
              </div>
              <div {...stylex.props(overviewStyles.summaryRow)}>
                <div {...stylex.props(overviewStyles.summaryLabel)}>Open problems</div>
                <div {...stylex.props(overviewStyles.summarySub)}>{openIncidents}</div>
              </div>
              <div {...stylex.props(overviewStyles.summaryRow)}>
                <div {...stylex.props(overviewStyles.summaryLabel)}>Data freshness</div>
                <div {...stylex.props(overviewStyles.summarySub)}>
                  {dataMode === 'demo'
                    ? 'Sample workspace'
                    : lastFetchedAt
                      ? 'Live'
                      : 'Pending'}
                </div>
              </div>
            </section>
          </Card>
        )}

      <div {...stylex.props(overviewStyles.kpiGrid)}>
        <KpiSparkCard
          label="Active Hosts"
          value={activeHosts.toLocaleString()}
          delta={`${agentHosts} agent`}
          deltaTone="ok"
          icon="hosts"
        />
        <KpiSparkCard
          label="Ingestion Rate"
          value={Math.round(metricsPerSec).toLocaleString()}
          unit="metrics/s"
          icon="metrics"
        />
        <KpiSparkCard
          label="Open Incidents"
          value={openIncidents}
          delta={`${alertsTotal} alerts`}
          deltaTone={openIncidents > 0 ? 'crit' : 'ok'}
          icon="incidents"
        />
        <KpiSparkCard
          label="Noise Reduction"
          value={`${noisePct}%`}
          icon="topology"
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
                  {selectedCluster.agentlessHosts} remote monitoring)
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
                View {t('nav.servers')}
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

      <TechnicalDetails
        summary={t('common.showTechnicalDetails')}
        hideSummary={t('common.hideTechnicalDetails')}
      >
        <div>
          Storage &amp; Telemetry Pipeline: ClickHouse TSDB (Gorilla+ZSTD) · PostgreSQL 19 +
          pgvector · Valkey · Kafka KRaft · mTLS :9443
        </div>
      </TechnicalDetails>

      <div>
        <a href="#/help/scope" {...stylex.props(overviewStyles.subtitle)}>
          What Hummingbird does and doesn&apos;t do
        </a>
      </div>
    </div>
  );
}
