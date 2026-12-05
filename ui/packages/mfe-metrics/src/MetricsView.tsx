import { useEffect, useMemo } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  ChartSkeleton,
  Input,
  Select,
} from '@hummingbird/design-system';
import {
  resolveTheme,
  setSelectedHostId,
  useAppDispatch,
  useAppSelector,
} from '@hummingbird/shell';
import {
  fetchMetricsQuery,
  streamMetrics,
  type StreamSource,
  type TimeWindow,
} from './metricsApi';
import {
  appendSample,
  setBackfill,
  setLoading,
  setMetricName,
  setQueryError,
  setStreamSource,
  setStreamStatus,
  setWindowRange,
} from './metricsSlice';
import { MetricChart } from './MetricChart';
import { metricsStyles } from './metrics.stylex';

const METRIC_OPTIONS = [
  { name: 'system.cpu.utilization', unit: '%' },
  { name: 'system.memory.utilization', unit: '%' },
  { name: 'system.disk.utilization', unit: '%' },
  { name: 'system.network.rx_bytes_per_sec', unit: 'bytes/s' },
  { name: 'system.network.tx_bytes_per_sec', unit: 'bytes/s' },
  { name: 'system.load.1m', unit: 'load' },
] as const;

const TIME_WINDOWS: TimeWindow[] = ['15m', '1h', '6h'];
const STREAM_SOURCES: { id: StreamSource; label: string }[] = [
  { id: 'gateway', label: 'Live Push' },
  { id: 'clickhouse', label: 'ClickHouse' },
];

export function MetricsView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const hostId = useAppSelector((s) => s.uiShell.selectedHostId);
  const themeMode = useAppSelector((s) => s.uiShell.themeMode);
  const systemTheme = useAppSelector((s) => s.uiShell.systemTheme);
  const resolvedTheme = resolveTheme(themeMode, systemTheme);

  const metricsState = useAppSelector((s) => s.metrics);
  const metricName = metricsState?.metricName ?? METRIC_OPTIONS[0].name;
  const windowRange = metricsState?.windowRange ?? '15m';
  const streamSource = metricsState?.streamSource ?? 'gateway';
  const points = metricsState?.points ?? [];
  const loading = metricsState?.loading ?? true;
  const streamStatus = metricsState?.streamStatus ?? 'connecting';
  const queryError = metricsState?.error ?? null;

  const activeUnit = useMemo(() => {
    const matched = METRIC_OPTIONS.find((m) => m.name === metricName);
    return points.at(-1)?.unit ?? matched?.unit ?? '';
  }, [metricName, points]);

  useEffect(() => {
    const controller = new AbortController();
    const trimmedHost = hostId.trim() || undefined;
    let active = true;

    async function loadAndStream() {
      dispatch(setLoading(true));
      dispatch(setQueryError(null));
      dispatch(setStreamStatus('connecting'));

      try {
        const backfill = await fetchMetricsQuery(
          { metric_name: metricName, host_id: trimmedHost, window: windowRange },
          token,
          controller.signal,
        );

        if (!active || controller.signal.aborted) {
          return;
        }
        dispatch(setBackfill(backfill));

        const lastTimestamp = backfill.at(-1)?.timestamp;
        await streamMetrics(
          {
            metric_name: metricName,
            host_id: trimmedHost,
            since: lastTimestamp,
            source: streamSource,
          },
          token,
          (sample) => {
            if (active) {
              dispatch(appendSample(sample));
            }
          },
          (status) => {
            if (active) {
              dispatch(setStreamStatus(status));
            }
          },
          controller.signal,
        );
      } catch (err) {
        if (controller.signal.aborted || !active) {
          return;
        }
        dispatch(setStreamStatus('error'));
        dispatch(setQueryError(err instanceof Error ? err.message : 'Failed to load metrics'));
      }
    }

    void loadAndStream();

    return () => {
      active = false;
      controller.abort();
    };
  }, [dispatch, metricName, hostId, windowRange, streamSource, token]);

  const statusTone =
    streamStatus === 'live' ? 'ok' : streamStatus === 'connecting' ? 'warn' : 'crit';

  return (
    <div {...stylex.props(metricsStyles.stack)}>
      <Card>
        <div {...stylex.props(metricsStyles.toolbar)}>
          <div {...stylex.props(metricsStyles.fieldGroup)}>
            <label {...stylex.props(metricsStyles.label)}>
              <span>Metric</span>
              <Select
                aria-label="Metric"
                value={metricName}
                onChange={(e) => dispatch(setMetricName(e.target.value))}
              >
                {METRIC_OPTIONS.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </label>

            <label {...stylex.props(metricsStyles.label)}>
              <span>Host</span>
              <Input
                aria-label="Host"
                value={hostId}
                onChange={(e) => dispatch(setSelectedHostId(e.target.value))}
                placeholder="dev-host-01"
              />
            </label>

            <div {...stylex.props(metricsStyles.label)}>
              <span>Window</span>
              <div role="group" aria-label="Time window" {...stylex.props(metricsStyles.windowRow)}>
                {TIME_WINDOWS.map((w) => (
                  <Button
                    key={w}
                    type="button"
                    variant={windowRange === w ? 'primary' : 'secondary'}
                    aria-pressed={windowRange === w}
                    onClick={() => dispatch(setWindowRange(w))}
                  >
                    {w}
                  </Button>
                ))}
              </div>
            </div>

            <div {...stylex.props(metricsStyles.label)}>
              <span>Stream</span>
              <div role="group" aria-label="Stream source" {...stylex.props(metricsStyles.windowRow)}>
                {STREAM_SOURCES.map((src) => (
                  <Button
                    key={src.id}
                    type="button"
                    variant={streamSource === src.id ? 'primary' : 'secondary'}
                    aria-pressed={streamSource === src.id}
                    onClick={() => dispatch(setStreamSource(src.id))}
                  >
                    {src.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <Badge tone={statusTone}>{streamStatus}</Badge>
        </div>
      </Card>

      {queryError && (
        <div role="alert" {...stylex.props(metricsStyles.errorBanner)}>
          {queryError}
        </div>
      )}

      {loading ? (
        <ChartSkeleton />
      ) : (
        <Card>
          <div {...stylex.props(metricsStyles.metaRow)}>
            <h2 {...stylex.props(metricsStyles.chartTitle)}>
              {metricName} {hostId.trim() ? `@ ${hostId.trim()}` : ''}
            </h2>
            <span {...stylex.props(metricsStyles.pointCount)}>{points.length} samples</span>
          </div>
          <MetricChart
            points={points}
            metricName={metricName}
            unit={activeUnit}
            theme={resolvedTheme}
          />
        </Card>
      )}
    </div>
  );
}
