import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  TableRegion,
  TableSkeleton,
} from '@hummingbird/design-system';
import { navigateToHost, useAppDispatch, useAppSelector } from '@hummingbird/shell';
import { fetchHosts } from './hostsApi';
import { setHosts, setHostsError, setHostsLoading, setHostsSearch } from './hostsSlice';
import { hostsStyles } from './hosts.stylex';

export function HostInventoryView() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const token = useAppSelector((s) => s.auth.token);
  const hostsState = useAppSelector((s) => s.hosts);
  const hosts = hostsState?.hosts ?? [];
  const search = hostsState?.search ?? '';
  const loading = hostsState?.loading ?? true;
  const error = hostsState?.error ?? null;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      dispatch(setHostsLoading(true));
      try {
        const items = await fetchHosts(token, controller.signal);
        if (active && !controller.signal.aborted) {
          dispatch(setHosts(items));
        }
      } catch (err) {
        if (active && !controller.signal.aborted) {
          dispatch(setHostsError(err instanceof Error ? err.message : 'Failed to load hosts'));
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
    const q = search.trim().toLowerCase();
    if (!q) {
      return hosts;
    }
    return hosts.filter((h) => h.host_id.toLowerCase().includes(q));
  }, [hosts, search]);

  const drillTo = (hostId: string, route: 'metrics' | 'logs') => {
    dispatch(navigateToHost({ hostId, route }));
    void navigate(`/${route}`);
  };

  return (
    <div {...stylex.props(hostsStyles.stack)}>
      <Card>
        <div {...stylex.props(hostsStyles.toolbar)}>
          <h2 {...stylex.props(hostsStyles.title)}>Host Inventory</h2>
          <Input
            aria-label="Filter hosts"
            placeholder="Filter by host ID..."
            value={search}
            onChange={(e) => dispatch(setHostsSearch(e.target.value))}
          />
        </div>
      </Card>

      {error && (
        <div role="alert" {...stylex.props(hostsStyles.errorBanner)}>
          {error}
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={5} label="Loading host inventory" />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState message="No hosts matched the current filter." />
        </Card>
      ) : (
        <TableRegion label="Discovered hosts">
          <thead>
            <tr>
              <th {...stylex.props(hostsStyles.th)}>Host ID</th>
              <th {...stylex.props(hostsStyles.th)}>Status</th>
              <th {...stylex.props(hostsStyles.th)}>Last Seen</th>
              <th {...stylex.props(hostsStyles.th)}>Metrics</th>
              <th {...stylex.props(hostsStyles.th)}>Inspect</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((host) => {
              const tone =
                host.status === 'offline' ? 'crit' : host.status === 'stale' ? 'warn' : 'ok';
              return (
                <tr key={host.host_id}>
                  <td {...stylex.props(hostsStyles.td, hostsStyles.monoCell)}>{host.host_id}</td>
                  <td {...stylex.props(hostsStyles.td)}>
                    <Badge tone={tone}>{host.status ?? 'online'}</Badge>
                  </td>
                  <td {...stylex.props(hostsStyles.td, hostsStyles.monoCell)}>{host.last_seen}</td>
                  <td {...stylex.props(hostsStyles.td, hostsStyles.monoCell)}>
                    {host.metric_count}
                  </td>
                  <td {...stylex.props(hostsStyles.td)}>
                    <div {...stylex.props(hostsStyles.actions)}>
                      <Button type="button" onClick={() => drillTo(host.host_id, 'metrics')}>
                        Metrics
                      </Button>
                      <Button type="button" onClick={() => drillTo(host.host_id, 'logs')}>
                        Logs
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableRegion>
      )}
    </div>
  );
}
