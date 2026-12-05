import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer } from '@hummingbird/shell';
import type { MetricPoint, StreamSource, StreamStatus, TimeWindow } from './metricsApi';

export const MAX_CHART_POINTS = 2000;

export interface MetricsState {
  metricName: string;
  windowRange: TimeWindow;
  streamSource: StreamSource;
  points: MetricPoint[];
  loading: boolean;
  streamStatus: StreamStatus;
  error: string | null;
}

const initialState: MetricsState = {
  metricName: 'system.cpu.utilization',
  windowRange: '15m',
  streamSource: 'gateway',
  points: [],
  loading: true,
  streamStatus: 'connecting',
  error: null,
};

export const metricsSlice = createSlice({
  name: 'metrics',
  initialState,
  reducers: {
    setMetricName(state, action: PayloadAction<string>) {
      state.metricName = action.payload;
    },
    setWindowRange(state, action: PayloadAction<TimeWindow>) {
      state.windowRange = action.payload;
    },
    setStreamSource(state, action: PayloadAction<StreamSource>) {
      state.streamSource = action.payload;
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
    },
    appendSample(state, action: PayloadAction<MetricPoint>) {
      state.points.push(action.payload);
      if (state.points.length > MAX_CHART_POINTS) {
        state.points.splice(0, state.points.length - MAX_CHART_POINTS);
      }
    },
    setStreamStatus(state, action: PayloadAction<StreamStatus>) {
      state.streamStatus = action.payload;
    },
    setQueryError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
      if (action.payload !== null) {
        state.loading = false;
      }
    },
  },
});

declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof metricsSlice> {}
}

export const injectedMetricsReducer = metricsSlice.injectInto(rootReducer);
export const {
  setMetricName,
  setWindowRange,
  setStreamSource,
  setLoading,
  setBackfill,
  appendSample,
  setStreamStatus,
  setQueryError,
} = metricsSlice.actions;
