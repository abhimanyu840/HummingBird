import { useEffect, type FormEvent } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  TableRegion,
  TableSkeleton,
} from '@hummingbird/design-system';
import { setSelectedHostId, useAppDispatch, useAppSelector } from '@hummingbird/shell';
import { fetchLogs, type LogSeverity } from './logsApi';
import { setLogSearch, setLogSeverity, setLogs, setLogsError, setLogsLoading } from './logsSlice';
import { logsStyles } from './logs.stylex';

const SEVERITIES: LogSeverity[] = ['ALL', 'INFO', 'WARN', 'ERROR', 'FATAL'];

export function LogExplorerView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const hostId = useAppSelector((s) => s.uiShell.selectedHostId);
  const logsState = useAppSelector((s) => s.logs);
  const entries = logsState?.entries ?? [];
  const severity = logsState?.severity ?? 'ALL';
  const search = logsState?.search ?? '';
  const loading = logsState?.loading ?? true;
  const error = logsState?.error ?? null;

  const runQuery = async (signal?: AbortSignal) => {
    dispatch(setLogsLoading(true));
    try {
      const items = await fetchLogs(
        { host_id: hostId, severity, search, limit: 200 },
        token,
        signal,
      );
      if (!signal?.aborted) {
        dispatch(setLogs(items));
      }
    } catch (err) {
      if (!signal?.aborted) {
        dispatch(setLogsError(err instanceof Error ? err.message : 'Failed to load logs'));
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void runQuery(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, hostId, severity]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runQuery();
  };

  return (
    <div {...stylex.props(logsStyles.stack)}>
      <Card>
        <form onSubmit={handleSubmit} {...stylex.props(logsStyles.toolbar)}>
          <label {...stylex.props(logsStyles.label)}>
            <span>Host</span>
            <Input
              aria-label="Log Host Filter"
              value={hostId}
              onChange={(e) => dispatch(setSelectedHostId(e.target.value))}
              placeholder="dev-host-01"
            />
          </label>

          <label {...stylex.props(logsStyles.label)}>
            <span>Severity</span>
            <Select
              aria-label="Log Severity"
              value={severity}
              onChange={(e) => dispatch(setLogSeverity(e.target.value as LogSeverity))}
            >
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </label>

          <label {...stylex.props(logsStyles.label)}>
            <span>Search</span>
            <Input
              aria-label="Log Search"
              value={search}
              onChange={(e) => dispatch(setLogSearch(e.target.value))}
              placeholder="substring..."
            />
          </label>

          <Button type="submit" variant="primary">
            Query Logs
          </Button>
        </form>
      </Card>

      {error && (
        <div role="alert" {...stylex.props(logsStyles.errorBanner)}>
          {error}
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={6} label="Loading logs" />
      ) : entries.length === 0 ? (
        <Card>
          <EmptyState message="No log records matched the current query." />
        </Card>
      ) : (
        <TableRegion label="Log records">
          <thead>
            <tr>
              <th {...stylex.props(logsStyles.th)}>Timestamp</th>
              <th {...stylex.props(logsStyles.th)}>Host</th>
              <th {...stylex.props(logsStyles.th)}>Severity</th>
              <th {...stylex.props(logsStyles.th)}>Message</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry, idx) => {
              const sev = entry.severity.toUpperCase();
              const tone =
                sev === 'ERROR' || sev === 'FATAL' ? 'crit' : sev === 'WARN' ? 'warn' : 'neutral';
              return (
                <tr key={`${entry.timestamp}-${entry.host_id}-${idx}`}>
                  <td {...stylex.props(logsStyles.td, logsStyles.mono)}>{entry.timestamp}</td>
                  <td {...stylex.props(logsStyles.td, logsStyles.mono)}>{entry.host_id}</td>
                  <td {...stylex.props(logsStyles.td)}>
                    <Badge tone={tone}>{sev}</Badge>
                  </td>
                  <td {...stylex.props(logsStyles.td, logsStyles.bodyCell)}>{entry.body}</td>
                </tr>
              );
            })}
          </tbody>
        </TableRegion>
      )}
    </div>
  );
}
