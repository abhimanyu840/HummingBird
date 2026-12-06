import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { HelpPage } from '../layout/HelpPage';
import { createAppStore } from '../store/store';

describe('HelpPage', () => {
  it('renders PageHeader with title "Help", tabs, and Scope promises/non-goals when section is scope', () => {
    render(
      <MemoryRouter initialEntries={['/help/scope']}>
        <HelpPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Help' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Glossary' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Scope' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Guides' })).toBeInTheDocument();

    expect(screen.getByText('One place to see everything')).toBeInTheDocument();
    expect(screen.getByText('Know what is wrong and why')).toBeInTheDocument();
    expect(screen.getByText('Your data stays with you')).toBeInTheDocument();

    expect(screen.getByText('Does not replace deep code-level APM')).toBeInTheDocument();
    expect(
      screen.getByText('Does not do browser/mobile user monitoring or session replay'),
    ).toBeInTheDocument();
    expect(screen.getByText('Does not do security scanning or SIEM')).toBeInTheDocument();
    expect(screen.getByText('Does not manage end-user devices')).toBeInTheDocument();
  });

  it('renders Glossary terms and filters them live via the search input', () => {
    render(
      <MemoryRouter initialEntries={['/help/glossary']}>
        <HelpPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Agent' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'PromQL' })).toBeInTheDocument();

    const search = screen.getByRole('searchbox', { name: 'Filter glossary terms...' });
    fireEvent.change(search, { target: { value: 'mTLS' } });

    expect(screen.getByRole('heading', { level: 3, name: 'mTLS' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: 'PromQL' })).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'zzzz-no-match' } });
    expect(screen.getByText('No glossary terms match your search.')).toBeInTheDocument();
  });

  it('switches to Guides tab and shows quick-start links', () => {
    render(
      <MemoryRouter initialEntries={['/help/glossary']}>
        <HelpPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Guides' }));
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '#/home');
    expect(screen.getByRole('link', { name: 'Open Servers & Devices' })).toHaveAttribute(
      'href',
      '#/servers',
    );
    expect(screen.getByRole('link', { name: 'Open Add Data / Integrations' })).toHaveAttribute(
      'href',
      '#/integrations',
    );
    expect(screen.getByRole('link', { name: 'View Scope' })).toHaveAttribute(
      'href',
      '#/help/scope',
    );
  });

  it('renders Onboarding & Quick Actions in Guides tab when Redux store is provided', () => {
    const store = createAppStore();
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/help/guides']}>
          <HelpPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Onboarding & Quick Actions' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Take a 60-second tour' }));
    expect(store.getState().uiShell.tourOpen).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Explore with sample data' }));
    expect(store.getState().uiShell.dataMode).toBe('demo');
    expect(screen.getByRole('button', { name: 'Exit sample data' })).toBeInTheDocument();
  });
});
