import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer, type SerializedApiError } from '@hummingbird/shell';
import type { CmdbDiffData, TopologyGraphData } from './topologyApi';

export type TopologyTab = 'map' | 'cmdb-diff';
export type TopologyLayoutName = 'cose' | 'breadthfirst';

export interface TopologyState {
  topology: TopologyGraphData;
  cmdbDiff: CmdbDiffData;
  activeTab: TopologyTab;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  layoutName: TopologyLayoutName;
  loading: boolean;
  error: SerializedApiError | string | null;
  lastFetchedAt: number | null;
}

const initialState: TopologyState = {
  topology: { nodes: [], edges: [], incidents: [] },
  cmdbDiff: { monitored_missing_from_cmdb: [], cmdb_unmonitored: [], matched_count: 0 },
  activeTab: 'map',
  selectedNodeId: null,
  selectedEdgeId: null,
  layoutName: 'cose',
  loading: true,
  error: null,
  lastFetchedAt: null,
};

export const topologySlice = createSlice({
  name: 'topology',
  initialState,
  reducers: {
    setTopologyLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setTopologyData(
      state,
      action: PayloadAction<{ topology: TopologyGraphData; cmdbDiff: CmdbDiffData }>,
    ) {
      state.topology = action.payload.topology;
      state.cmdbDiff = action.payload.cmdbDiff;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    setTopologyError(state, action: PayloadAction<SerializedApiError | string | null>) {
      state.error = action.payload;
      state.loading = false;
    },
    setActiveTab(state, action: PayloadAction<TopologyTab>) {
      state.activeTab = action.payload;
    },
    setSelectedNodeId(state, action: PayloadAction<string | null>) {
      state.selectedNodeId = action.payload;
      if (action.payload !== null) {
        state.selectedEdgeId = null;
      }
    },
    setSelectedEdgeId(state, action: PayloadAction<string | null>) {
      state.selectedEdgeId = action.payload;
      if (action.payload !== null) {
        state.selectedNodeId = null;
      }
    },
    setLayoutName(state, action: PayloadAction<TopologyLayoutName>) {
      state.layoutName = action.payload;
    },
    clearSelection(state) {
      state.selectedNodeId = null;
      state.selectedEdgeId = null;
    },
  },
});

declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof topologySlice> {}
}

export const injectedTopologyReducer = topologySlice.injectInto(rootReducer);
export const {
  setTopologyLoading,
  setTopologyData,
  setTopologyError,
  setActiveTab,
  setSelectedNodeId,
  setSelectedEdgeId,
  setLayoutName,
  clearSelection,
} = topologySlice.actions;
