import { useEffect, useMemo, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  CardListSkeleton,
  EmptyState,
} from '@hummingbird/design-system';
import { useAppDispatch, useAppSelector } from '@hummingbird/shell';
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

export function IncidentListView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const incState = useAppSelector((s) => s.incidents);
  const incidents = incState?.incidents ?? [];
  const statusFilter = incState?.statusFilter ?? 'all';
  const loading = incState?.loading ?? true;
  const error = incState?.error ?? null;
  const [drawerIncident, setDrawerIncident] = useState<Incident | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      dispatch(setIncidentsLoading(true));
      try {
        const items = await fetchIncidents(token, controller.signal);
        if (active && !controller.signal.aborted) {
          dispatch(setIncidents(items));
        }
      } catch (err) {
        if (active && !controller.signal.aborted) {
          dispatch(setIncidentsError(err instanceof Error ? err.message : 'Failed to load incidents'));
        }
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [dispatch, token]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') {
      return incidents;
    }
    return incidents.filter((i) => i.status === statusFilter);
  }, [incidents, statusFilter]);

  const handleTransition = async (inc: Incident, next: IncidentStatus) => {
    try {
      const updated = await updateIncidentStatus(inc.id, next, token);
      dispatch(patchIncident(updated));
    } catch (err) {
      dispatch(setIncidentsError(err instanceof Error ? err.message : 'Failed to update incident'));
    }
  };

  return (
    <div {...stylex.props(incidentsStyles.stack)}>
      <Card>
        <div {...stylex.props(incidentsStyles.toolbar)}>
          <h2 {...stylex.props(incidentsStyles.title)}>Incidents</h2>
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
        <div role="alert" {...stylex.props(incidentsStyles.errorBanner)}>
          {error}
        </div>
      )}

      {loading ? (
        <CardListSkeleton cards={3} label="Loading incidents" />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState message="No incidents in this state." />
        </Card>
      ) : (
        filtered.map((inc) => {
          const sevTone =
            inc.severity === 'critical' ? 'crit' : inc.severity === 'warning' ? 'warn' : 'ok';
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
                  <Badge tone={sevTone}>{inc.severity}</Badge>
                  <Badge tone={statusTone}>{inc.status}</Badge>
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
