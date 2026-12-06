import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer, type SerializedApiError } from '@hummingbird/shell';
import type {
  MetricPoint,
  PromqlAggregation,
  PromqlMatrixSeries,
  PromqlVectorSample,
  ResultViewMode,
  StreamSource,
  StreamStatus,
  TimeWindow,
} from './metricsApi';

export const MAX_CHART_POINTS = 2000;

export const DEMO_LABELS: string[] = ['__name__', 'host_id', 'env', 'region', 'service'];

export const DEMO_SERIES: Record<string, string>[] = [
  {
    __name__: 'system.cpu.utilization',
    host_id: 'prod-core-01',
    env: 'production',
    region: 'us-east-1',
    service: 'checkout-api',
  },
  {
    __name__: 'system.cpu.utilization',
    host_id: 'prod-core-02',
    env: 'production',
    region: 'us-east-1',
    service: 'payments-worker',
  },
  {
    __name__: 'system.memory.utilization',
    host_id: 'prod-core-01',
    env: 'production',
    region: 'us-east-1',
    service: 'checkout-api',
  },
  {
    __name__: 'system.disk.utilization',
    host_id: 'db-replica-01',
    env: 'production',
    region: 'eu-west-1',
    service: 'clickhouse-shard-1',
  },
];

function demoUnitForMetric(metricName: string): string {
  if (metricName.includes('bytes_per_sec')) {
    return 'bytes/s';
  }
  if (metricName.includes('load')) {
    return 'load';
  }
  return '%';
}

export function buildDemoPoints(
  metricName: string,
  hostId?: string,
  window: TimeWindow = '15m',
): MetricPoint[] {
  const unit = demoUnitForMetric(metricName);
  const host = hostId?.trim() || 'prod-core-01';
  const count = window === '15m' ? 16 : window === '1h' ? 24 : 36;
  const baseTs = 1764920000000;
  const stepMs = window === '15m' ? 60_000 : window === '1h' ? 150_000 : 600_000;
  const baseVal = metricName.includes('memory') ? 64 : metricName.includes('disk') ? 51 : 43;

  return Array.from({ length: count }, (_, idx) => {
    const wave = Math.sin(idx * 0.45) * 6 + (idx % 4) * 1.1;
    const rawValue = unit === 'bytes/s' ? Math.round((baseVal * 2200 + wave * 180) * 10) / 10 : Math.round((baseVal + wave) * 10) / 10;
    return {
      timestamp: new Date(baseTs + idx * stepMs).toISOString(),
      value: rawValue,
      host_id: host,
      metric_name: metricName,
      unit,
    };
  });
}

export function buildDemoMatrix(opts: {
  metric: string;
  aggregation: PromqlAggregation;
  hostId?: string;
  window: TimeWindow;
}): PromqlMatrixSeries[] {
  const hosts = opts.hostId?.trim() ? [opts.hostId.trim()] : ['prod-core-01', 'prod-core-02'];
  const count = opts.window === '15m' ? 16 : opts.window === '1h' ? 24 : 36;
  const baseSec = 1764920000;
  const stepSec = opts.window === '15m' ? 60 : opts.window === '1h' ? 150 : 600;
  const aggOffset =
    opts.aggregation === 'max' ? 11 : opts.aggregation === 'min' ? -9 : opts.aggregation === 'sum' ? 38 : 0;

  return hosts.map((host, hostIdx) => ({
    metric: {
      __name__: opts.metric,
      host_id: host,
      aggregation: opts.aggregation,
    },
    values: Array.from({ length: count }, (_, idx) => {
      const val = Math.max(
        1,
        Math.round((42 + hostIdx * 7 + aggOffset + Math.sin(idx * 0.5 + hostIdx) * 8) * 100) / 100,
      );
      return [baseSec + idx * stepSec, val.toFixed(2)] as [number, string];
    }),
  }));
}

export function buildDemoVector(opts: {
  metric: string;
  aggregation: PromqlAggregation;
  hostId?: string;
}): PromqlVectorSample[] {
  const matrix = buildDemoMatrix({ ...opts, window: '15m' });
  return matrix.map((series) => {
    const last = series.values[series.values.length - 1] ?? [1764920900, '42.00'];
    return {
      metric: series.metric,
      value: last,
    };
  });
}

export interface MetricsState {
  metricName: string;
  aggregation: PromqlAggregation;
  windowRange: TimeWindow;
  streamSource: StreamSource;
  resultView: ResultViewMode;
  promqlExpr: string;
  studioOpen: boolean;
  points: MetricPoint[];
  matrixSeries: PromqlMatrixSeries[];
  instantSamples: PromqlVectorSample[];
  labels: string[];
  seriesList: Record<string, string>[];
  loading: boolean;
  streamStatus: StreamStatus;
  error: SerializedApiError | string | null;
  lastFetchedAt: number | null;
}

const initialState: MetricsState = {
  metricName: 'system.cpu.utilization',
  aggregation: 'none',
  windowRange: '15m',
  streamSource: 'gateway',
  resultView: 'range',
  promqlExpr: 'system.cpu.utilization',
  studioOpen: false,
  points: [],
  matrixSeries: [],
  instantSamples: [],
  labels: [],
  seriesList: [],
  loading: true,
  streamStatus: 'connecting',
  error: null,
  lastFetchedAt: null,
};

export const metricsSlice = createSlice({
  name: 'metrics',
  initialState,
  reducers: {
    setMetricName(state, action: PayloadAction<string>) {
      state.metricName = action.payload;
    },
    setAggregation(state, action: PayloadAction<PromqlAggregation>) {
      state.aggregation = action.payload;
    },
    setWindowRange(state, action: PayloadAction<TimeWindow>) {
      state.windowRange = action.payload;
    },
    setStreamSource(state, action: PayloadAction<StreamSource>) {
      state.streamSource = action.payload;
    },
    setResultView(state, action: PayloadAction<ResultViewMode>) {
      state.resultView = action.payload;
    },
    setPromqlExpr(state, action: PayloadAction<string>) {
      state.promqlExpr = action.payload;
    },
    setStudioOpen(state, action: PayloadAction<boolean>) {
      state.studioOpen = action.payload;
    },
    setLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setBackfill(state, action: PayloadAction<MetricPoint[]>) {
      const data = action.payload;
      state.points =
        data.length > MAX_CHART_POINTS ? data.slice(data.length - MAX_CHART_POINTS) : data;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    setMatrixSeries(state, action: PayloadAction<PromqlMatrixSeries[]>) {
      state.matrixSeries = action.payload;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    setInstantSamples(state, action: PayloadAction<PromqlVectorSample[]>) {
      state.instantSamples = action.payload;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    setLabels(state, action: PayloadAction<string[]>) {
      state.labels = action.payload;
    },
    setSeriesList(state, action: PayloadAction<Record<string, string>[]>) {
      state.seriesList = action.payload;
    },
    appendSample(state, action: PayloadAction<MetricPoint>) {
      state.points.push(action.payload);
      if (state.points.length > MAX_CHART_POINTS) {
        state.points.splice(0, state.points.length - MAX_CHART_POINTS);
      }
      state.lastFetchedAt = Date.now();
    },
    setStreamStatus(state, action: PayloadAction<StreamStatus>) {
      state.streamStatus = action.payload;
    },
    setQueryError(state, action: PayloadAction<SerializedApiError | string | null>) {
      state.error = action.payload;
      if (action.payload !== null) {
        state.loading = false;
      }
    },
    resetPromqlData(state) {
      state.points = [];
      state.matrixSeries = [];
      state.instantSamples = [];
      state.labels = [];
      state.seriesList = [];
      state.error = null;
      state.lastFetchedAt = null;
    },
  },
});

declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof metricsSlice> {}
}

export const injectedMetricsReducer = metricsSlice.injectInto(rootReducer);
export const {
  setMetricName,
  setAggregation,
  setWindowRange,
  setStreamSource,
  setResultView,
  setPromqlExpr,
  setStudioOpen,
  setLoading,
  setBackfill,
  setMatrixSeries,
  setInstantSamples,
  setLabels,
  setSeriesList,
  appendSample,
  setStreamStatus,
  setQueryError,
  resetPromqlData,
} = metricsSlice.actions;
