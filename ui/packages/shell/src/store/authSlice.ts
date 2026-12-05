import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

const DEFAULT_DEV_TOKEN =
  import.meta.env.VITE_DEV_TOKEN ?? 'hb_dev_token_local_only_00000001';

export interface AuthState {
  token: string;
}

const initialState: AuthState = {
  token: DEFAULT_DEV_TOKEN,
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setToken(state, action: PayloadAction<string>) {
      state.token = action.payload;
    },
  },
});

export const { setToken } = authSlice.actions;
