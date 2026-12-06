import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import {
  CardListSkeleton,
  ChartSkeleton,
  TableSkeleton,
  ViewSkeleton,
} from '@hummingbird/design-system';

const LoginPage = lazy(() =>
  import('../layout/LoginPage').then((m) => ({ default: m.LoginPage })),
);

const MetricsView = lazy(() =>
  import('@hummingbird/mfe-metrics').then((m) => ({ default: m.MetricsView })),
);
const HostInventoryView = lazy(() =>
  import('@hummingbird/mfe-hosts').then((m) => ({ default: m.HostInventoryView })),
);
const LogExplorerView = lazy(() =>
  import('@hummingbird/mfe-logs').then((m) => ({ default: m.LogExplorerView })),
);
const AlertRuleBuilderView = lazy(() =>
  import('@hummingbird/mfe-alerts').then((m) => ({ default: m.AlertRuleBuilderView })),
);
const IncidentListView = lazy(() =>
  import('@hummingbird/mfe-incidents').then((m) => ({ default: m.IncidentListView })),
);
const TopologyView = lazy(() =>
  import('@hummingbird/mfe-topology').then((m) => ({ default: m.TopologyView })),
);
const AdminView = lazy(() =>
  import('@hummingbird/mfe-admin').then((m) => ({ default: m.AdminView })),
);
const ConnectionsHubView = lazy(() =>
  import('@hummingbird/mfe-connections').then((m) => ({ default: m.ConnectionsHubView })),
);
const OverviewView = lazy(() =>
  import('@hummingbird/mfe-overview').then((m) => ({ default: m.OverviewView })),
);

export function AppRouter() {
  return (
    <Routes>
      <Route
        path="/metrics"
        element={
          <Suspense fallback={<ChartSkeleton />}>
            <MetricsView />
          </Suspense>
        }
      />
      <Route
        path="/hosts"
        element={
          <Suspense fallback={<TableSkeleton rows={6} label="Loading host inventory" />}>
            <HostInventoryView />
          </Suspense>
        }
      />
      <Route
        path="/logs"
        element={
          <Suspense fallback={<TableSkeleton rows={8} label="Loading log explorer" />}>
            <LogExplorerView />
          </Suspense>
        }
      />
      <Route
        path="/alerts"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading alert rules" />}>
            <AlertRuleBuilderView />
          </Suspense>
        }
      />
      <Route
        path="/incidents"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading incidents" />}>
            <IncidentListView />
          </Suspense>
        }
      />
      <Route
        path="/topology"
        element={
          <Suspense fallback={<ChartSkeleton />}>
            <TopologyView />
          </Suspense>
        }
      />
      <Route
        path="/admin"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading admin governance" />}>
            <AdminView />
          </Suspense>
        }
      />
      <Route
        path="/login"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <LoginPage />
          </Suspense>
        }
      />
      <Route
        path="/overview"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading command center" />}>
            <OverviewView />
          </Suspense>
        }
      />
      <Route
        path="/connections"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading integrations hub" />}>
            <ConnectionsHubView />
          </Suspense>
        }
      />
      <Route path="*" element={<Navigate to="/metrics" replace />} />
    </Routes>
  );
}
