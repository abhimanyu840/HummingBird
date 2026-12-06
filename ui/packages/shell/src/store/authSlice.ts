import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export const DEFAULT_DEV_TOKEN =
  import.meta.env.VITE_DEV_TOKEN ?? 'hb_dev_token_local_only_00000001';

export type AuthMethod = 'token' | 'oidc' | 'saml' | 'ldap' | 'demo';

export interface AuthState {
  token: string;
  authMethod: AuthMethod;
  userLabel: string;
  role: string;
  email: string;
  signInModalOpen: boolean;
}

const initialState: AuthState = {
  token: DEFAULT_DEV_TOKEN,
  authMethod: 'token',
  userLabel: 'Local Admin',
  role: 'viewer',
  email: '',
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
      action: PayloadAction<{
        token: string;
        authMethod: AuthMethod;
        userLabel: string;
        role?: string;
        email?: string;
      }>,
    ) {
      state.token = action.payload.token;
      state.authMethod = action.payload.authMethod;
      state.userLabel = action.payload.userLabel;
      state.role = action.payload.role ?? state.role;
      state.email = action.payload.email ?? state.email;
    },
    setSignInModalOpen(state, action: PayloadAction<boolean>) {
      state.signInModalOpen = action.payload;
    },
    signOut(state) {
      state.token = '';
      state.authMethod = 'token';
      state.userLabel = 'Signed out';
      state.role = 'viewer';
      state.email = '';
    },
  },
});

export const { setToken, setAuthSession, setSignInModalOpen, signOut } = authSlice.actions;
