import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export const DEFAULT_DEV_TOKEN =
  import.meta.env.VITE_DEV_TOKEN ?? 'hb_dev_token_local_only_00000001';

export type AuthMethod = 'token' | 'oidc' | 'saml' | 'ldap' | 'demo';

export interface AuthState {
  token: string;
  authMethod: AuthMethod;
  userLabel: string;
  signInModalOpen: boolean;
}

const initialState: AuthState = {
  token: DEFAULT_DEV_TOKEN,
  authMethod: 'token',
  userLabel: 'Local Admin',
  signInModalOpen: false,
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setToken(state, action: PayloadAction<string>) {
      state.token = action.payload;
    },
    setAuthSession(
      state,
      action: PayloadAction<{ token: string; authMethod: AuthMethod; userLabel: string }>,
    ) {
      state.token = action.payload.token;
      state.authMethod = action.payload.authMethod;
      state.userLabel = action.payload.userLabel;
    },
    setSignInModalOpen(state, action: PayloadAction<boolean>) {
      state.signInModalOpen = action.payload;
    },
    signOut(state) {
      state.token = '';
      state.authMethod = 'token';
      state.userLabel = 'Signed out';
    },
  },
});

export const { setToken, setAuthSession, setSignInModalOpen, signOut } = authSlice.actions;
