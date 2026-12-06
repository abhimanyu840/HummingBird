import { useCallback, useEffect, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  CardListSkeleton,
  ErrorPanel,
  FreshnessBadge,
  PageHeader,
  ToastRegion,
  type ToastItem,
} from '@hummingbird/design-system';
import {
  openHelpDrawer,
  serializeApiError,
  useAppDispatch,
  useAppSelector,
  useI18n,
} from '@hummingbird/shell';
import {
  fetchAiEngine,
  fetchConnectors,
  fetchEnrolledAgents,
  fetchEnrollmentTokens,
  fetchJsonEndpoints,
  fetchOverview,
  fetchPollTargets,
  fetchProfiles,
  fetchSources,
} from './connectionsApi';
import {
  resetConnectionsState,
  setActiveTab,
  setConnectionsData,
  setConnectionsError,
  setConnectionsLoading,
  type ConnectionsPartialError,
  type ConnectionsTab,
} from './connectionsSlice';
import { connectionsStyles } from './connections.stylex';
import { createDemoConnectionsDataset } from './demoFixtures';
import { AddServerWizard } from './components/AddServerWizard';
import { RemoteMonitorWizard } from './components/RemoteMonitorWizard';
import { AiEngineTab } from './tabs/AiEngineTab';
import { AgentOnboardingTab } from './tabs/AgentOnboardingTab';
import { ConnectorsTab } from './tabs/ConnectorsTab';
import { DatabasesTab } from './tabs/DatabasesTab';
import { UniversalTelemetryTab } from './tabs/UniversalTelemetryTab';

const TABS: ReadonlyArray<{ id: ConnectionsTab; label: string }> = [
  { id: 'databases', label: 'Databases & Storage' },
  { id: 'connectors', label: 'Enterprise Connectors & Collectors' },
  { id: 'telemetry', label: 'Universal Telemetry Studio' },
  { id: 'agents', label: 'Agent Onboarding & Fleet' },
  { id: 'ai', label: 'AI & LLM Engine' },
];

const ENDPOINT_LABELS = [
  'Data Sources',
  'Connectors',
  'Mapping Profiles',
  'Poll Targets',
  'JSON Endpoints',
  'Enrollment Tokens',
  'Enrolled Agents',
  'AI Engine',
  'Fleet Overview',
] as const;

export function ConnectionsHubView() {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const token = useAppSelector((s) => s.auth.token);
  const activeTab = useAppSelector((s) => s.connections?.activeTab ?? 'databases');
  const loading = useAppSelector((s) => s.connections?.loading ?? false);
  const error = useAppSelector((s) => s.connections?.error ?? null);
  const partialErrors = useAppSelector((s) => s.connections?.partialErrors ?? []);
  const lastFetchedAt = useAppSelector((s) => s.connections?.lastFetchedAt ?? null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [addServerOpen, setAddServerOpen] = useState(false);
  const [remoteMonitorOpen, setRemoteMonitorOpen] = useState(false);
  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  useEffect(() => {
    const syncWizardFromUrl = () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash || '';
      const qIndex = hash.indexOf('?');
      const hashParams = qIndex >= 0 ? new URLSearchParams(hash.slice(qIndex)) : null;
      const searchParams = window.location.search
        ? new URLSearchParams(window.location.search)
        : null;
      const wizard = hashParams?.get('wizard') ?? searchParams?.get('wizard');
      if (wizard === 'add-server') {
        setAddServerOpen(true);
      } else if (wizard === 'remote') {
        setRemoteMonitorOpen(true);
      }
    };
    syncWizardFromUrl();
    window.addEventListener('hashchange', syncWizardFromUrl);
    return () => window.removeEventListener('hashchange', syncWizardFromUrl);
  }, []);

  const notify = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id, durationMs: toast.durationMs ?? 4500 }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      if (dataMode === 'demo') {
        epochRef.current += 1;
        const demo = createDemoConnectionsDataset();
        dispatch(
          setConnectionsData({
            ...demo,
            selectedProfileId: demo.profiles[0]?.id ?? null,
            partialErrors: [],
          }),
        );
        return;
      }

      epochRef.current += 1;
      const currentEpoch = epochRef.current;
      dispatch(setConnectionsLoading(true));

      const results = await Promise.allSettled([
        fetchSources(token, signal),
        fetchConnectors(token, signal),
        fetchProfiles(token, signal),
        fetchPollTargets(token, signal),
        fetchJsonEndpoints(token, signal),
        fetchEnrollmentTokens(token, signal),
        fetchEnrolledAgents(token, signal),
        fetchAiEngine(token, signal),
        fetchOverview(token, signal),
      ]);

      if (signal?.aborted || currentEpoch !== epochRef.current) {
        return;
      }

      const [
        sourcesRes,
        connectorsRes,
        profilesRes,
        targetsRes,
        endpointsRes,
        tokensRes,
        agentsRes,
        aiRes,
        overviewRes,
      ] = results;

      const collectedErrors: ConnectionsPartialError[] = [];
      results.forEach((res, index) => {
        if (res.status === 'rejected') {
          collectedErrors.push({
            source: ENDPOINT_LABELS[index] ?? `Endpoint ${index + 1}`,
            error: serializeApiError(res.reason),
          });
        }
      });

      const allFailed = results.every((r) => r.status === 'rejected');
      if (allFailed) {
        const firstErr = results[0].status === 'rejected' ? results[0].reason : null;
        dispatch(setConnectionsError(serializeApiError(firstErr)));
        return;
      }

      const profiles = profilesRes.status === 'fulfilled' ? profilesRes.value : undefined;
      dispatch(
        setConnectionsData({
          sources: sourcesRes.status === 'fulfilled' ? sourcesRes.value : undefined,
          connectors: connectorsRes.status === 'fulfilled' ? connectorsRes.value : undefined,
          profiles,
          selectedProfileId: profiles && profiles.length > 0 ? profiles[0].id : null,
          pollTargets: targetsRes.status === 'fulfilled' ? targetsRes.value : undefined,
          jsonEndpoints: endpointsRes.status === 'fulfilled' ? endpointsRes.value : undefined,
          enrollmentTokens: tokensRes.status === 'fulfilled' ? tokensRes.value : undefined,
          enrolledAgents: agentsRes.status === 'fulfilled' ? agentsRes.value : undefined,
          aiEngine: aiRes.status === 'fulfilled' ? aiRes.value : undefined,
          agentFootprint:
            overviewRes.status === 'fulfilled' ? overviewRes.value.agent_footprint : undefined,
          partialErrors: collectedErrors,
        }),
      );
    },
    [dataMode, token, dispatch],
  );

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode === 'live' && prevMode === 'demo') {
      dispatch(resetConnectionsState());
    }

    const controller = new AbortController();
    void reload(controller.signal);

    return () => {
      controller.abort();
    };
  }, [dataMode, activeTenantId, reload, dispatch]);

  const activeError = error ?? partialErrors[0]?.error ?? null;
  const partialSummary =
    !error && partialErrors.length > 0
      ? `${partialErrors.length} integration endpoint${partialErrors.length === 1 ? '' : 's'} failed to load (${partialErrors.map((p) => p.source).join(', ')})`
      : undefined;

  return (
    <div {...stylex.props(connectionsStyles.stack)}>
      <PageHeader
        title={t('nav.integrations')}
        description={t('pages.integrations.description')}
        onInContextHelpClick={() => dispatch(openHelpDrawer('connections'))}
        primaryAction={
          <Button type="button" variant="primary" onClick={() => setAddServerOpen(true)}>
            Add a server
          </Button>
        }
        secondaryControls={
          <>
            <Button type="button" variant="secondary" onClick={() => setRemoteMonitorOpen(true)}>
              Monitor without installing
            </Button>
            {dataMode === 'live' ? (
              <FreshnessBadge
                updatedAt={lastFetchedAt}
                hasError={Boolean(error) || partialErrors.length > 0}
              />
            ) : null}
          </>
        }
        helpTo="/help/glossary"
      />

      <Card>
        <div {...stylex.props(connectionsStyles.toolbar)}>
          <div
            role="tablist"
            aria-label="Add Data / Integrations Sections"
            {...stylex.props(connectionsStyles.tabRow)}
          >
            {TABS.map((tab) => (
              <Button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                variant={activeTab === tab.id ? 'primary' : 'secondary'}
                onClick={() => dispatch(setActiveTab(tab.id))}
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {dataMode === 'demo' ? (
        <div role="status" {...stylex.props(connectionsStyles.bannerDemo)}>
          Pitch Demo Mode — simulated local state
        </div>
      ) : null}

      {activeError ? (
        <ErrorPanel
          error={activeError}
          title={partialSummary}
          onRetry={() => void reload()}
          context={
            partialErrors.length > 0 && !error
              ? `Add Data / Integrations (${partialErrors.map((p) => p.source).join(', ')})`
              : 'Add Data / Integrations'
          }
        />
      ) : null}

      {loading ? (
        <CardListSkeleton cards={3} label="Loading add data and integrations" />
      ) : activeTab === 'databases' ? (
        <DatabasesTab onNotify={notify} />
      ) : activeTab === 'connectors' ? (
        <ConnectorsTab
          onNotify={notify}
          onOpenRemoteMonitor={() => setRemoteMonitorOpen(true)}
        />
      ) : activeTab === 'telemetry' ? (
        <UniversalTelemetryTab onNotify={notify} />
      ) : activeTab === 'agents' ? (
        <AgentOnboardingTab
          onNotify={notify}
          onOpenAddServer={() => setAddServerOpen(true)}
        />
      ) : activeTab === 'ai' ? (
        <AiEngineTab onNotify={notify} />
      ) : null}

      <AddServerWizard
        open={addServerOpen}
        onClose={() => setAddServerOpen(false)}
        onEnrolled={() => void reload()}
      />
      <RemoteMonitorWizard
        open={remoteMonitorOpen}
        onClose={() => setRemoteMonitorOpen(false)}
        onSaved={() => void reload()}
      />

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
