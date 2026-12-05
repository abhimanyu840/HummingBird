import { lazy, Suspense } from 'react';
import {
  CardListSkeleton,
  ChartSkeleton,
  TableSkeleton,
} from '@hummingbird/design-system';
import type { MfeRoute } from '../store/uiShellSlice';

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

export function AppRouter({ route }: { route: MfeRoute }) {
  switch (route) {
    case 'metrics':
      return (
        <Suspense fallback={<ChartSkeleton />}>
          <MetricsView />
        </Suspense>
      );
    case 'hosts':
      return (
        <Suspense fallback={<TableSkeleton rows={6} label="Loading host inventory" />}>
          <HostInventoryView />
        </Suspense>
      );
    case 'logs':
      return (
        <Suspense fallback={<TableSkeleton rows={8} label="Loading log explorer" />}>
          <LogExplorerView />
        </Suspense>
      );
    case 'alerts':
      return (
        <Suspense fallback={<CardListSkeleton cards={4} label="Loading alert rules" />}>
          <AlertRuleBuilderView />
        </Suspense>
      );
    case 'incidents':
      return (
        <Suspense fallback={<CardListSkeleton cards={4} label="Loading incidents" />}>
          <IncidentListView />
        </Suspense>
      );
    case 'topology':
      return (
        <Suspense fallback={<ChartSkeleton />}>
          <TopologyView />
        </Suspense>
      );
    case 'admin':
      return (
        <Suspense fallback={<CardListSkeleton cards={3} label="Loading admin console" />}>
          <AdminView />
        </Suspense>
      );
  }
}
