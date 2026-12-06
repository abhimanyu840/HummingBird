import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  CardListSkeleton,
  EmptyState,
  ErrorPanel,
  FreshnessBadge,
  KpiSparkCard,
  PageHeader,
  StatusPill,
} from '@hummingbird/design-system';
import {
  openHelpDrawer,
  serializeApiError,
  setDataMode,
  useAppDispatch,
  useAppSelector,
  useI18n,
} from '@hummingbird/shell';
import {
  fetchIncidents,
  updateIncidentStatus,
  type Incident,
  type IncidentStatus,
} from './incidentsApi';
import {
  patchIncident,
  setIncidents,
  setIncidentsError,
  setIncidentsLoading,
  setStatusFilter,
} from './incidentsSlice';
import { incidentsStyles } from './incidents.stylex';
import { AiEvidenceDrawer } from './AiEvidenceDrawer';

const FILTERS: ReadonlyArray<'all' | IncidentStatus> = ['all', 'open', 'acknowledged', 'resolved'];

const DEMO_INCIDENTS: Incident[] = [
  {
    id: 'inc-demo-101',
    title: 'Payment Gateway Latency Spike (p99 > 2.4s)',
    severity: 'critical',
    status: 'open',
    host_id: 'prod-core-00001',
    created_at: '2026-12-06T00:08:12Z',
  },
  {
    id: 'inc-demo-102',
    title: 'Kafka Consumer Lag on Telemetry Ingest Partition 4',
    severity: 'warning',
    status: 'acknowledged',
    host_id: 'prod-core-00008',
    created_at: '2026-12-05T23:54:00Z',
  },
  {
    id: 'inc-demo-103',
    title: 'SNMP Collector Timeout Recovered on Core Switch',
    severity: 'info',
    status: 'resolved',
    host_id: 'prod-core-00014',
    created_at: '2026-12-05T22:30:45Z',
  },
];

export function IncidentListView() {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const incState = useAppSelector((s) => s.incidents);
  const incidents = incState?.incidents ?? [];
  const statusFilter = incState?.statusFilter ?? 'all';
  const loading = incState?.loading ?? true;
  const error = incState?.error ?? null;
  const lastFetchedAt = incState?.lastFetchedAt ?? null;
  const [drawerIncident, setDrawerIncident] = useState<Incident | null>(null);

  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const loadIncidents = useCallback(async () => {
    if (dataMode === 'demo') {
      epochRef.current += 1;
      dispatch(setIncidents(DEMO_INCIDENTS));
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    epochRef.current += 1;
    const currentEpoch = epochRef.current;

    dispatch(setIncidentsLoading(true));
    try {
      const items = await fetchIncidents(token, controller.signal);
      if (!controller.signal.aborted && currentEpoch === epochRef.current) {
        dispatch(setIncidents(items));
      }
    } catch (err) {
      if (!controller.signal.aborted && currentEpoch === epochRef.current) {
        dispatch(setIncidentsError(serializeApiError(err)));
      }
    }
  }, [dataMode, dispatch, token]);

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode !== 'demo' && prevMode === 'demo') {
      dispatch(setIncidents([]));
    }

    void loadIncidents();
    return () => {
      abortRef.current?.abort();
    };
  }, [dataMode, activeTenantId, dispatch, loadIncidents]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') {
      return incidents;
    }
    return incidents.filter((i) => i.status === statusFilter);
  }, [incidents, statusFilter]);

  const kpis = useMemo(() => {
    let open = 0;
    let critical = 0;
    let acknowledged = 0;
    let resolved = 0;
    for (const inc of incidents) {
      if (inc.status === 'open') open += 1;
      else if (inc.status === 'acknowledged') acknowledged += 1;
      else if (inc.status === 'resolved') resolved += 1;
      if (inc.severity === 'critical' && inc.status !== 'resolved') critical += 1;
    }
    return { open, critical, acknowledged, resolved };
  }, [incidents]);

  const handleTransition = async (inc: Incident, next: IncidentStatus) => {
    if (dataMode === 'demo') {
      dispatch(patchIncident({ ...inc, status: next }));
      return;
    }

    try {
      const updated = await updateIncidentStatus(inc.id, next, token);
      dispatch(patchIncident(updated));
    } catch (err) {
      dispatch(setIncidentsError(serializeApiError(err)));
    }
  };

  return (
    <div {...stylex.props(incidentsStyles.stack)}>
      <PageHeader
        title={t('nav.problems')}
        description={t('pages.problems.description')}
        secondaryControls={<FreshnessBadge updatedAt={lastFetchedAt} hasError={Boolean(error)} />}
        helpTo="/help/glossary"
        onInContextHelpClick={() => dispatch(openHelpDrawer('problems'))}
      />
      <div {...stylex.props(incidentsStyles.kpiStrip)}>
        <KpiSparkCard
          label="Open Incidents"
          value={kpis.open}
          delta={kpis.open > 0 ? 'Active Triage' : 'Clear'}
          deltaTone={kpis.open > 0 ? 'crit' : 'ok'}
          icon="incidents"
        />
        <KpiSparkCard
          label="Critical"
          value={kpis.critical}
          delta={kpis.critical > 0 ? 'RCA Ready' : 'Nominal'}
          deltaTone={kpis.critical > 0 ? 'crit' : 'ok'}
        />
        <KpiSparkCard
          label="Acknowledged"
          value={kpis.acknowledged}
          deltaTone={kpis.acknowledged > 0 ? 'warn' : 'neutral'}
        />
        <KpiSparkCard
          label="Resolved (24h)"
          value={kpis.resolved}
          deltaTone="ok"
        />
      </div>

      <Card>
        <div {...stylex.props(incidentsStyles.toolbar)}>
          <div {...stylex.props(incidentsStyles.titleGroup)}>
            <StatusPill
              tone={dataMode === 'demo' ? 'info' : 'ok'}
              label={dataMode === 'demo' ? 'Demo Correlation' : 'Live Correlation'}
              pulse={dataMode !== 'demo'}
            />
          </div>
          <div role="group" aria-label="Incident status filter" {...stylex.props(incidentsStyles.filterRow)}>
            {FILTERS.map((f) => (
              <Button
                key={f}
                type="button"
                variant={statusFilter === f ? 'primary' : 'secondary'}
                aria-pressed={statusFilter === f}
                onClick={() => dispatch(setStatusFilter(f))}
              >
                {f}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {error && (
        <ErrorPanel
          error={error}
          onRetry={() => void loadIncidents()}
          context="Problems"
        />
      )}

      {loading ? (
        <CardListSkeleton cards={3} label="Loading incidents" />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon="incidents"
            title={t('emptyStates.problems.title')}
            description={t('emptyStates.problems.description')}
            primaryAction={
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  window.location.hash = '#/alert-rules';
                }}
              >
                View Alert Rules
              </Button>
            }
            secondaryAction={
              <Button type="button" onClick={() => dispatch(openHelpDrawer('problems'))}>
                {t('emptyStates.problems.secondaryAction')}
              </Button>
            }
            sampleAction={
              dataMode !== 'demo' ? (
                <Button type="button" onClick={() => dispatch(setDataMode('demo'))}>
                  {t('emptyStates.problems.sampleAction')}
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        filtered.map((inc) => {
          const sevTone =
            inc.severity === 'critical' ? 'crit' : inc.severity === 'warning' ? 'warn' : 'info';
          const statusTone =
            inc.status === 'open' ? 'crit' : inc.status === 'acknowledged' ? 'warn' : 'ok';
          return (
            <Card key={inc.id}>
              <div {...stylex.props(incidentsStyles.cardRow)}>
                <div>
                  <h3 {...stylex.props(incidentsStyles.incTitle)}>{inc.title}</h3>
                  <p {...stylex.props(incidentsStyles.incMeta)}>
                    {inc.host_id ?? 'cluster'} · {inc.created_at}
                  </p>
                </div>
                <div {...stylex.props(incidentsStyles.actions)}>
                  <StatusPill tone={sevTone} label={inc.severity} pulse={inc.severity === 'critical' && inc.status === 'open'} />
                  <StatusPill tone={statusTone} label={inc.status} />
                  <Button type="button" onClick={() => setDrawerIncident(inc)}>
                    AI Evidence
                  </Button>
                  {inc.status === 'open' && (
                    <Button type="button" onClick={() => void handleTransition(inc, 'acknowledged')}>
                      Acknowledge
                    </Button>
                  )}
                  {inc.status !== 'resolved' && (
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => void handleTransition(inc, 'resolved')}
                    >
                      Resolve
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          );
        })
      )}

      {drawerIncident && (
        <AiEvidenceDrawer
          incident={drawerIncident}
          token={token}
          onClose={() => setDrawerIncident(null)}
        />
      )}
    </div>
  );
}
