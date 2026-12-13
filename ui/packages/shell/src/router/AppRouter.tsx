import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router';
import {
  CardListSkeleton,
  ChartSkeleton,
  ErrorPanel,
  TableSkeleton,
  ViewSkeleton,
} from '@hummingbird/design-system';
import { useAppSelector } from '../store/store';

const LoginPage = lazy(() =>
  import('../layout/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const InvitePage = lazy(() =>
  import('../layout/InvitePage').then((m) => ({ default: m.InvitePage })),
);
const HelpPage = lazy(() =>
  import('../layout/HelpPage').then((m) => ({ default: m.HelpPage })),
);
const DashboardsView = lazy(() =>
  import('@hummingbird/mfe-dashboards').then((m) => ({ default: m.DashboardsView })),
);
const ReportsView = lazy(() =>
  import('@hummingbird/mfe-dashboards').then((m) => ({ default: m.ReportsView })),
);
const KioskDashboardView = lazy(() =>
  import('@hummingbird/mfe-dashboards').then((m) => ({ default: m.KioskDashboardView })),
);
const ServiceHealthSlosView = lazy(() =>
  import('@hummingbird/mfe-service-health').then((m) => ({ default: m.ServiceHealthSlosView })),
);
const StatusPageView = lazy(() =>
  import('@hummingbird/mfe-service-health').then((m) => ({ default: m.StatusPageView })),
);

const MetricsView = lazy(() =>
  import('@hummingbird/mfe-metrics').then((m) => ({ default: m.MetricsView })),
);
const HostInventoryView = lazy(() =>
  import('@hummingbird/mfe-hosts').then((m) => ({ default: m.HostInventoryView })),
);
const HostDetailView = lazy(() =>
  import('@hummingbird/mfe-hosts').then((m) => ({ default: m.HostDetailView })),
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
const ProblemDetailView = lazy(() =>
  import('@hummingbird/mfe-incidents').then((m) => ({ default: m.ProblemDetailView })),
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
const StoriesGalleryPage = lazy(() =>
  import('../StoriesGalleryPage').then((m) => ({ default: m.StoriesGalleryPage })),
);

function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: ReadonlyArray<string>;
  children: ReactNode;
}) {
  const role = useAppSelector((s) => s.auth.role);
  if (!allowedRoles.includes(role)) {
    return (
      <ErrorPanel
        error={{
          message: 'You do not have permission to view this page.',
          status: 403,
          causeClass: 'permission',
        }}
        title="Access restricted"
      />
    );
  }
  return <>{children}</>;
}

function LegacyHostDetailRedirect() {
  const { hostId } = useParams<{ hostId: string }>();
  const target = hostId ? `/servers/${encodeURIComponent(hostId)}` : '/servers';
  return <Navigate to={target} replace />;
}

const ALLOWED_LANDING_PAGES = new Set([
  '/home',
  '/servers',
  '/problems',
  '/metrics',
  '/dashboards',
  '/slos',
]);

export function AppRouter() {
  const rawLandingPage = useAppSelector((s) => s.uiShell.defaultLandingPage);
  const landingPath = ALLOWED_LANDING_PAGES.has(rawLandingPage) ? rawLandingPage : '/home';
  return (
    <Routes>
      {/* Primary U1 Routes */}
      <Route
        path="/home"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading home" />}>
            <OverviewView />
          </Suspense>
        }
      />
      <Route
        path="/servers"
        element={
          <Suspense fallback={<TableSkeleton rows={6} label="Loading servers and devices" />}>
            <HostInventoryView />
          </Suspense>
        }
      />
      <Route
        path="/servers/:hostId"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading host details" />}>
            <HostDetailView />
          </Suspense>
        }
      />
      <Route
        path="/service-map"
        element={
          <Suspense fallback={<ChartSkeleton />}>
            <TopologyView />
          </Suspense>
        }
      />
      <Route
        path="/metrics"
        element={
          <Suspense fallback={<ChartSkeleton />}>
            <MetricsView />
          </Suspense>
        }
      />
      <Route
        path="/logs"
        element={
          <Suspense fallback={<TableSkeleton rows={8} label="Loading logs" />}>
            <LogExplorerView />
          </Suspense>
        }
      />
      <Route
        path="/problems"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading problems" />}>
            <IncidentListView />
          </Suspense>
        }
      />
      <Route
        path="/problems/:id"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading problem" />}>
            <ProblemDetailView />
          </Suspense>
        }
      />
      <Route
        path="/alert-rules"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading alert rules" />}>
            <AlertRuleBuilderView />
          </Suspense>
        }
      />
      <Route
        path="/dashboards"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <DashboardsView />
          </Suspense>
        }
      />
      <Route
        path="/dashboards/:dashboardId"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <DashboardsView />
          </Suspense>
        }
      />
      <Route
        path="/kiosk/dashboards/:dashboardId"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <KioskDashboardView />
          </Suspense>
        }
      />
      <Route
        path="/reports"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <ReportsView />
          </Suspense>
        }
      />
      <Route
        path="/slos"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <ServiceHealthSlosView />
          </Suspense>
        }
      />
      <Route
        path="/status"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <StatusPageView />
          </Suspense>
        }
      />
      <Route
        path="/integrations"
        element={
          <RoleGuard allowedRoles={['operator', 'admin']}>
            <Suspense fallback={<CardListSkeleton cards={4} label="Loading integrations" />}>
              <ConnectionsHubView />
            </Suspense>
          </RoleGuard>
        }
      />

      {/* Admin Sub-routes */}
      <Route
        path="/admin/users"
        element={
          <RoleGuard allowedRoles={['admin']}>
            <Suspense fallback={<CardListSkeleton cards={4} label="Loading users and access" />}>
              <AdminView />
            </Suspense>
          </RoleGuard>
        }
      />
      <Route
        path="/admin/privacy"
        element={
          <RoleGuard allowedRoles={['admin']}>
            <Suspense fallback={<CardListSkeleton cards={4} label="Loading data and privacy" />}>
              <AdminView />
            </Suspense>
          </RoleGuard>
        }
      />
      <Route
        path="/admin/audit"
        element={
          <RoleGuard allowedRoles={['admin', 'auditor']}>
            <Suspense fallback={<CardListSkeleton cards={4} label="Loading audit log" />}>
              <AdminView />
            </Suspense>
          </RoleGuard>
        }
      />
      <Route
        path="/admin/settings"
        element={
          <RoleGuard allowedRoles={['admin']}>
            <Suspense fallback={<CardListSkeleton cards={4} label="Loading settings and license" />}>
              <AdminView />
            </Suspense>
          </RoleGuard>
        }
      />

      {/* Help Routes */}
      <Route
        path="/help"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <HelpPage initialSection="glossary" />
          </Suspense>
        }
      />
      <Route
        path="/help/glossary"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <HelpPage initialSection="glossary" />
          </Suspense>
        }
      />
      <Route
        path="/help/scope"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <HelpPage initialSection="scope" />
          </Suspense>
        }
      />
      <Route
        path="/help/guides"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <HelpPage initialSection="guides" />
          </Suspense>
        }
      />
      <Route
        path="/help/changelog"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <HelpPage initialSection="changelog" />
          </Suspense>
        }
      />
      <Route
        path="/help/support"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <HelpPage initialSection="support" />
          </Suspense>
        }
      />
      <Route
        path="/help/status"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <HelpPage initialSection="status" />
          </Suspense>
        }
      />
      <Route
        path="/status"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <HelpPage initialSection="status" />
          </Suspense>
        }
      />
      <Route
        path="/how-it-works"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <HelpPage initialSection="status" />
          </Suspense>
        }
      />

      {/* Auth Route */}
      <Route
        path="/stories"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <StoriesGalleryPage />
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
        path="/invite"
        element={
          <Suspense fallback={<ViewSkeleton />}>
            <InvitePage />
          </Suspense>
        }
      />

      {/* Root & Legacy Hash Redirects */}
      <Route path="/" element={<Navigate to={landingPath} replace />} />
      <Route path="/overview" element={<Navigate to="/home" replace />} />
      <Route path="/hosts" element={<Navigate to="/servers" replace />} />
      <Route path="/hosts/:hostId" element={<LegacyHostDetailRedirect />} />
      <Route path="/topology" element={<Navigate to="/service-map" replace />} />
      <Route path="/incidents" element={<Navigate to="/problems" replace />} />
      <Route path="/alerts" element={<Navigate to="/alert-rules" replace />} />
      <Route path="/connections" element={<Navigate to="/integrations" replace />} />
      <Route path="/admin" element={<Navigate to="/admin/users" replace />} />

      {/* Fallback */}
      <Route path="*" element={<Navigate to={landingPath} replace />} />
    </Routes>
  );
}
