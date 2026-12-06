import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  ChartSkeleton,
  DataTable,
  ErrorPanel,
  FreshnessBadge,
  Input,
  PageHeader,
  paginateArray,
  Select,
  TechnicalDetails,
  type ColumnDef,
} from '@hummingbird/design-system';
import {
  resolveTheme,
  serializeApiError,
  setSelectedHostId,
  useAppDispatch,
  useAppSelector,
  useI18n,
} from '@hummingbird/shell';
import {
  buildPromqlExpression,
  fetchMetricsQuery,
  fetchPromqlLabels,
  fetchPromqlQuery,
  fetchPromqlQueryRange,
  fetchPromqlSeries,
  streamMetrics,
  type PromqlAggregation,
  type ResultViewMode,
  type StreamSource,
  type TimeWindow,
} from './metricsApi';
import {
  DEMO_LABELS,
  DEMO_SERIES,
  appendSample,
  buildDemoMatrix,
  buildDemoPoints,
  buildDemoVector,
  resetPromqlData,
  setAggregation,
  setBackfill,
  setInstantSamples,
  setLabels,
  setLoading,
  setMatrixSeries,
  setMetricName,
  setPromqlExpr,
  setQueryError,
  setResultView,
  setSeriesList,
  setStreamSource,
  setStreamStatus,
  setStudioOpen,
  setWindowRange,
} from './metricsSlice';
import { MetricChart } from './MetricChart';
import { PromqlStudio } from './PromqlStudio';
import { metricsStyles } from './metrics.stylex';

const METRIC_OPTIONS = [
  { name: 'system.cpu.utilization', unit: '%' },
  { name: 'system.memory.utilization', unit: '%' },
  { name: 'system.disk.utilization', unit: '%' },
  { name: 'system.network.rx_bytes_per_sec', unit: 'bytes/s' },
  { name: 'system.network.tx_bytes_per_sec', unit: 'bytes/s' },
  { name: 'system.load.1m', unit: 'load' },
] as const;

const AGGREGATION_OPTIONS: { value: PromqlAggregation; labelKey?: string; label: string }[] = [
  { value: 'none', labelKey: 'common.aggregationEach', label: 'Each reading' },
  { value: 'avg', label: 'avg by (host_id)' },
  { value: 'sum', label: 'sum by (host_id)' },
  { value: 'min', label: 'min by (host_id)' },
  { value: 'max', label: 'max by (host_id)' },
];

const TIME_WINDOWS: TimeWindow[] = ['15m', '1h', '6h'];
const STREAM_SOURCES: { id: StreamSource; labelKey: string }[] = [
  { id: 'gateway', labelKey: 'common.live' },
  { id: 'clickhouse', labelKey: 'common.history' },
];

function computeWindowBounds(window: TimeWindow): { start: string; end: string; step: string } {
  const endSec = Math.floor(Date.now() / 1000);
  const durationSec = window === '15m' ? 900 : window === '1h' ? 3600 : 21600;
  const step = window === '15m' ? '15s' : window === '1h' ? '60s' : '300s';
  return {
    start: String(endSec - durationSec),
    end: String(endSec),
    step,
  };
}

function formatMetricLabels(metric: Record<string, string>): string {
  const name = metric.__name__ ?? 'metric';
  const attrs = Object.entries(metric)
    .filter(([k]) => k !== '__name__' && k !== 'host_id')
    .map(([k, v]) => `${k}="${v}"`);
  return attrs.length > 0 ? `${name}{${attrs.join(', ')}}` : name;
}

export function MetricsView() {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const hostId = useAppSelector((s) => s.uiShell.selectedHostId);
  const themeMode = useAppSelector((s) => s.uiShell.themeMode);
  const systemTheme = useAppSelector((s) => s.uiShell.systemTheme);
  const resolvedTheme = resolveTheme(themeMode, systemTheme);

  const metricsState = useAppSelector((s) => s.metrics);
  const metricName = metricsState?.metricName ?? METRIC_OPTIONS[0].name;
  const aggregation = metricsState?.aggregation ?? 'none';
  const windowRange = metricsState?.windowRange ?? '15m';
  const streamSource = metricsState?.streamSource ?? 'gateway';
  const resultView = metricsState?.resultView ?? 'range';
  const promqlExpr = metricsState?.promqlExpr ?? metricName;
  const studioOpen = metricsState?.studioOpen ?? false;
  const points = metricsState?.points ?? [];
  const matrixSeries = metricsState?.matrixSeries ?? [];
  const instantSamples = metricsState?.instantSamples ?? [];
  const labels = metricsState?.labels ?? [];
  const seriesList = metricsState?.seriesList ?? [];
  const loading = metricsState?.loading ?? true;
  const streamStatus = metricsState?.streamStatus ?? 'connecting';
  const queryError = metricsState?.error ?? null;
  const lastFetchedAt = metricsState?.lastFetchedAt ?? null;

  const [studioRunning, setStudioRunning] = useState(false);
  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const activeUnit = useMemo(() => {
    const matched = METRIC_OPTIONS.find((m) => m.name === metricName);
    return points.at(-1)?.unit ?? matched?.unit ?? '';
  }, [metricName, points]);

  const compiledBuilderExpr = useMemo(
    () =>
      buildPromqlExpression({
        metric: metricName,
        aggregation,
        hostId: hostId.trim() || undefined,
        byLabel: aggregation !== 'none' ? 'host_id' : undefined,
      }),
    [metricName, aggregation, hostId],
  );

  useEffect(() => {
    dispatch(setPromqlExpr(compiledBuilderExpr));
  }, [compiledBuilderExpr, dispatch]);

  const runQuery = useCallback(
    async (prevMode?: string) => {
      const trimmedHost = hostId.trim() || undefined;

      if (dataMode === 'demo') {
        epochRef.current += 1;
        dispatch(setQueryError(null));
        dispatch(setBackfill(buildDemoPoints(metricName, trimmedHost, windowRange)));
        dispatch(
          setMatrixSeries(
            buildDemoMatrix({
              metric: metricName,
              aggregation,
              hostId: trimmedHost,
              window: windowRange,
            }),
          ),
        );
        dispatch(
          setInstantSamples(
            buildDemoVector({
              metric: metricName,
              aggregation,
              hostId: trimmedHost,
            }),
          ),
        );
        dispatch(setLabels(DEMO_LABELS));
        dispatch(setSeriesList(DEMO_SERIES));
        dispatch(setStreamStatus('live'));
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      epochRef.current += 1;
      const currentEpoch = epochRef.current;

      dispatch(setLoading(true));
      dispatch(setQueryError(null));
      dispatch(setStreamStatus('connecting'));

      try {
        if (prevMode === 'demo' || aggregation !== 'none' || resultView === 'instant') {
          const bounds = computeWindowBounds(windowRange);
          const [rangeRes, instantRes, labelsRes, seriesRes] = await Promise.allSettled([
            fetchPromqlQueryRange(
              {
                query: compiledBuilderExpr,
                start: bounds.start,
                end: bounds.end,
                step: bounds.step,
              },
              token,
              controller.signal,
            ),
            fetchPromqlQuery({ query: compiledBuilderExpr }, token, controller.signal),
            fetchPromqlLabels(token, controller.signal),
            fetchPromqlSeries(metricName, token, controller.signal),
          ]);

          if (controller.signal.aborted || currentEpoch !== epochRef.current) {
            return;
          }

          if (rangeRes.status === 'fulfilled') {
            dispatch(setMatrixSeries(rangeRes.value));
          }
          if (instantRes.status === 'fulfilled') {
            dispatch(setInstantSamples(instantRes.value));
          }
          if (labelsRes.status === 'fulfilled') {
            dispatch(setLabels(labelsRes.value));
          }
          if (seriesRes.status === 'fulfilled') {
            dispatch(setSeriesList(seriesRes.value));
          }
        }

        const backfill = await fetchMetricsQuery(
          { metric_name: metricName, host_id: trimmedHost, window: windowRange },
          token,
          controller.signal,
        );

        if (controller.signal.aborted || currentEpoch !== epochRef.current) {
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
            if (!controller.signal.aborted && currentEpoch === epochRef.current) {
              dispatch(appendSample(sample));
            }
          },
          (status) => {
            if (!controller.signal.aborted && currentEpoch === epochRef.current) {
              dispatch(setStreamStatus(status));
            }
          },
          controller.signal,
        );
      } catch (err) {
        if (controller.signal.aborted || currentEpoch !== epochRef.current) {
          return;
        }
        dispatch(setStreamStatus('error'));
        dispatch(setQueryError(serializeApiError(err)));
      }
    },
    [
      aggregation,
      compiledBuilderExpr,
      dataMode,
      dispatch,
      hostId,
      metricName,
      resultView,
      streamSource,
      token,
      windowRange,
    ],
  );

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode !== 'demo' && prevMode === 'demo') {
      dispatch(resetPromqlData());
    }

    void runQuery(prevMode);

    return () => {
      abortRef.current?.abort();
    };
  }, [dataMode, dispatch, runQuery]);

  useEffect(() => {
    if (dataMode === 'demo' || !studioOpen || labels.length > 0) {
      return;
    }
    const controller = new AbortController();
    void Promise.allSettled([
      fetchPromqlLabels(token, controller.signal),
      fetchPromqlSeries(metricName, token, controller.signal),
    ]).then(([labelsRes, seriesRes]) => {
      if (controller.signal.aborted) {
        return;
      }
      if (labelsRes.status === 'fulfilled') {
        dispatch(setLabels(labelsRes.value));
      }
      if (seriesRes.status === 'fulfilled') {
        dispatch(setSeriesList(seriesRes.value));
      }
    });

    return () => controller.abort();
  }, [dataMode, studioOpen, labels.length, metricName, token, dispatch]);

  const handleRunStudioQuery = useCallback(
    async (expr: string, mode: ResultViewMode) => {
      const trimmed = expr.trim();
      if (!trimmed) {
        return;
      }
      dispatch(setPromqlExpr(trimmed));
      dispatch(setResultView(mode));
      dispatch(setQueryError(null));

      if (dataMode === 'demo') {
        const trimmedHost = hostId.trim() || undefined;
        if (mode === 'range') {
          dispatch(
            setMatrixSeries(
              buildDemoMatrix({
                metric: metricName,
                aggregation,
                hostId: trimmedHost,
                window: windowRange,
              }),
            ),
          );
        } else {
          dispatch(
            setInstantSamples(
              buildDemoVector({
                metric: metricName,
                aggregation,
                hostId: trimmedHost,
              }),
            ),
          );
        }
        return;
      }

      setStudioRunning(true);
      try {
        if (mode === 'range') {
          const bounds = computeWindowBounds(windowRange);
          const matrix = await fetchPromqlQueryRange(
            {
              query: trimmed,
              start: bounds.start,
              end: bounds.end,
              step: bounds.step,
            },
            token,
          );
          dispatch(setMatrixSeries(matrix));
        } else {
          const vector = await fetchPromqlQuery({ query: trimmed }, token);
          dispatch(setInstantSamples(vector));
        }
      } catch (err) {
        dispatch(setQueryError(serializeApiError(err)));
      } finally {
        setStudioRunning(false);
      }
    },
    [aggregation, dataMode, dispatch, hostId, metricName, token, windowRange],
  );

  const instantColumns = useMemo<ColumnDef<(typeof instantSamples)[number]>[]>(
    () => [
      {
        id: 'series',
        header: 'Series',
        accessorFn: (sample) => formatMetricLabels(sample.metric),
        cell: ({ row }) => (
          <span {...stylex.props(metricsStyles.monoCell)}>
            {formatMetricLabels(row.original.metric)}
          </span>
        ),
      },
      {
        id: 'host',
        header: 'Host',
        accessorFn: (sample) => sample.metric.host_id ?? '—',
        cell: ({ row }) => (
          <span {...stylex.props(metricsStyles.monoCell)}>
            {row.original.metric.host_id ?? '—'}
          </span>
        ),
      },
      {
        id: 'value',
        header: 'Value',
        accessorFn: (sample) => sample.value[1],
        cell: ({ row }) => (
          <span {...stylex.props(metricsStyles.monoCell)}>{row.original.value[1]}</span>
        ),
      },
      {
        id: 'timestamp',
        header: 'Timestamp',
        accessorFn: (sample) => sample.value[0],
        cell: ({ row }) => (
          <span {...stylex.props(metricsStyles.mutedMono)}>
            {new Date(row.original.value[0] * 1000).toISOString()}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div {...stylex.props(metricsStyles.stack)}>
      <PageHeader
        title={t('nav.metrics')}
        description={t('pages.metrics.description')}
        secondaryControls={
          <FreshnessBadge
            updatedAt={lastFetchedAt}
            streamConnected={streamStatus === 'live' && dataMode === 'live'}
            hasError={Boolean(queryError)}
          />
        }
        helpTo="/help/glossary"
      />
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
              <span>Aggregation</span>
              <Select
                aria-label="Aggregation"
                value={aggregation}
                onChange={(e) => dispatch(setAggregation(e.target.value as PromqlAggregation))}
              >
                {AGGREGATION_OPTIONS.map((agg) => (
                  <option key={agg.value} value={agg.value}>
                    {agg.labelKey ? t(agg.labelKey) : agg.label}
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
                    {t(src.labelKey)}
                  </Button>
                ))}
              </div>
            </div>

            <div {...stylex.props(metricsStyles.label)}>
              <span>View</span>
              <div role="group" aria-label="Result view" {...stylex.props(metricsStyles.windowRow)}>
                <Button
                  type="button"
                  variant={resultView === 'range' ? 'primary' : 'secondary'}
                  aria-pressed={resultView === 'range'}
                  onClick={() => dispatch(setResultView('range'))}
                >
                  Range Chart
                </Button>
                <Button
                  type="button"
                  variant={resultView === 'instant' ? 'primary' : 'secondary'}
                  aria-pressed={resultView === 'instant'}
                  onClick={() => dispatch(setResultView('instant'))}
                >
                  Instant Table
                </Button>
              </div>
            </div>
          </div>

          <div {...stylex.props(metricsStyles.badgeRow)}>
            <Button
              type="button"
              variant="secondary"
              onClick={() => dispatch(setStudioOpen(true))}
            >
              PromQL Studio
            </Button>
            <FreshnessBadge
              updatedAt={lastFetchedAt}
              streamConnected={streamStatus === 'live' && dataMode === 'live'}
              hasError={Boolean(queryError)}
            />
          </div>
        </div>
      </Card>

      {queryError && (
        <ErrorPanel
          error={queryError}
          onRetry={() => void runQuery()}
          context="Performance"
        />
      )}

      {loading ? (
        <ChartSkeleton />
      ) : resultView === 'range' ? (
        <Card>
          <div {...stylex.props(metricsStyles.metaRow)}>
            <h3 {...stylex.props(metricsStyles.chartTitle)}>
              {metricName} {hostId.trim() ? `@ ${hostId.trim()}` : ''}
            </h3>
          </div>
          <MetricChart
            points={points}
            matrixSeries={aggregation !== 'none' ? matrixSeries : undefined}
            metricName={metricName}
            unit={activeUnit}
            theme={resolvedTheme}
          />
          <TechnicalDetails
            summary={t('common.showTechnicalDetails')}
            hideSummary={t('common.hideTechnicalDetails')}
          >
            <div>
              {points.length > 0 ? `${points.length} samples` : `${matrixSeries.length} series`} ·
              PromQL: {promqlExpr}
            </div>
          </TechnicalDetails>
        </Card>
      ) : (
        <Card>
          <div {...stylex.props(metricsStyles.metaRow)}>
            <h3 {...stylex.props(metricsStyles.chartTitle)}>
              {metricName} {hostId.trim() ? `@ ${hostId.trim()}` : ''}
            </h3>
          </div>
          <DataTable
            label="Instant PromQL Results"
            columns={instantColumns}
            queryKey={['metrics-instant', promqlExpr, instantSamples.length]}
            fetchPage={(page) => Promise.resolve(paginateArray(instantSamples, page, 25))}
            initialPage={paginateArray(instantSamples, 0, 25)}
            height={380}
            initialSkeletonRows={8}
            emptyMessage="No instant vector samples returned."
          />
          <TechnicalDetails
            summary={t('common.showTechnicalDetails')}
            hideSummary={t('common.hideTechnicalDetails')}
          >
            <div>
              {instantSamples.length} series · Instant Vector ({promqlExpr})
            </div>
          </TechnicalDetails>
        </Card>
      )}

      <PromqlStudio
        open={studioOpen}
        onClose={() => dispatch(setStudioOpen(false))}
        expression={promqlExpr}
        onExpressionChange={(expr) => dispatch(setPromqlExpr(expr))}
        labels={labels}
        seriesList={seriesList}
        resultView={resultView}
        onResultViewChange={(mode) => dispatch(setResultView(mode))}
        onRunQuery={(expr, mode) => void handleRunStudioQuery(expr, mode)}
        running={studioRunning}
        error={typeof queryError === 'string' ? queryError : (queryError?.message ?? null)}
      />
    </div>
  );
}
