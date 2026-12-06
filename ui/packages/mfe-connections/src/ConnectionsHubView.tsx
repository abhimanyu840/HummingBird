import { useCallback, useEffect, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  CardListSkeleton,
  ToastRegion,
  type ToastItem,
} from '@hummingbird/design-system';
import { useAppDispatch, useAppSelector } from '@hummingbird/shell';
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
  type ConnectionsTab,
} from './connectionsSlice';
import { connectionsStyles } from './connections.stylex';
import { createDemoConnectionsDataset } from './demoFixtures';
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

export function ConnectionsHubView() {
  const dispatch = useAppDispatch();
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const token = useAppSelector((s) => s.auth.token);
  const activeTab = useAppSelector((s) => s.connections?.activeTab ?? 'databases');
  const loading = useAppSelector((s) => s.connections?.loading ?? false);
  const error = useAppSelector((s) => s.connections?.error ?? null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  const notify = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id, durationMs: toast.durationMs ?? 4500 }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode === 'demo') {
      epochRef.current += 1;
      const demo = createDemoConnectionsDataset();
      dispatch(
        setConnectionsData({
          ...demo,
          selectedProfileId: demo.profiles[0]?.id ?? null,
        }),
      );
      return;
    }

    if (prevMode === 'demo') {
      dispatch(resetConnectionsState());
    }

    epochRef.current += 1;
    const currentEpoch = epochRef.current;
    const controller = new AbortController();
    dispatch(setConnectionsLoading(true));

    void (async () => {
      const results = await Promise.allSettled([
        fetchSources(token, controller.signal),
        fetchConnectors(token, controller.signal),
        fetchProfiles(token, controller.signal),
        fetchPollTargets(token, controller.signal),
        fetchJsonEndpoints(token, controller.signal),
        fetchEnrollmentTokens(token, controller.signal),
        fetchEnrolledAgents(token, controller.signal),
        fetchAiEngine(token, controller.signal),
        fetchOverview(token, controller.signal),
      ]);

      if (controller.signal.aborted || currentEpoch !== epochRef.current) {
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

      const allFailed = results.every((r) => r.status === 'rejected');
      if (allFailed) {
        const firstErr = results[0].status === 'rejected' ? results[0].reason : null;
        dispatch(
          setConnectionsError(
            firstErr instanceof Error ? firstErr.message : 'Failed to load connections data',
          ),
        );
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
        }),
      );
    })();

    return () => {
      controller.abort();
    };
  }, [dataMode, activeTenantId, token, dispatch]);

  return (
    <div {...stylex.props(connectionsStyles.stack)}>
      <Card>
        <div {...stylex.props(connectionsStyles.toolbar)}>
          <h2 {...stylex.props(connectionsStyles.title)}>
            Guided Integrations, Discovery &amp; Credential Hub
          </h2>
          <div
            role="tablist"
            aria-label="Integrations Hub Sections"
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

      {error ? (
        <div role="alert" {...stylex.props(connectionsStyles.errorBanner)}>
          {error}
        </div>
      ) : null}

      {loading ? (
        <CardListSkeleton cards={3} label="Loading integrations hub" />
      ) : activeTab === 'databases' ? (
        <DatabasesTab onNotify={notify} />
      ) : activeTab === 'connectors' ? (
        <ConnectorsTab onNotify={notify} />
      ) : activeTab === 'telemetry' ? (
        <UniversalTelemetryTab onNotify={notify} />
      ) : activeTab === 'agents' ? (
        <AgentOnboardingTab onNotify={notify} />
      ) : activeTab === 'ai' ? (
        <AiEngineTab onNotify={notify} />
      ) : null}

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
