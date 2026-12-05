import './base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { HashRouter } from 'react-router';
import { store } from './store/store';
import { AppShell } from './layout/AppShell';

if (import.meta.env.DEV) {
  void import('virtual:stylex:runtime');
}

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    <Provider store={store}>
      <HashRouter>
        <AppShell />
      </HashRouter>
    </Provider>
  </StrictMode>,
);
