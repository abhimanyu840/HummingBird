import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore } from '@hummingbird/shell';
import { AdminView } from './AdminView';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderAdmin() {
  const store = createAppStore();
  return render(
    <MemoryRouter initialEntries={['/admin/users']}>
      <Provider store={store}>
        <AdminView />
      </Provider>
    </MemoryRouter>,
  );
}

describe('AdminView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists entity resolution candidates and active merge links and triggers merge/split', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/v1/resolution/candidates') {
        return jsonResponse({
          candidates: [
            {
              id: 'cand-1',
              source_entity_id: 'ent-dt-1',
              target_entity_id: 'ent-ag-1',
              source_name: 'web-prod-01 (dynatrace)',
              target_name: 'web-prod-01 (agent)',
              confidence: 0.72,
              match_signals: ['hostname'],
              status: 'pending',
              created_at: '2026-12-05T10:00:00Z',
            },
          ],
          merge_links: [
            {
              id: 'link-1',
              canonical_entity_id: 'ent-sn-1',
              merged_entity_id: 'ent-me-1',
              source_system: 'manageengine',
              confidence: 0.9,
              match_signals: ['fqdn'],
              status: 'active',
              resolved_by: 'auto',
              created_at: '2026-12-05T09:00:00Z',
            },
          ],
        });
      }
      if (url === '/api/v1/resolution/merge' && init?.method === 'POST') {
        return jsonResponse({
          id: 'link-2',
          canonical_entity_id: 'ent-dt-1',
          merged_entity_id: 'ent-ag-1',
          source_system: 'dynatrace',
          confidence: 0.72,
          match_signals: ['hostname'],
          status: 'active',
          resolved_by: 'manual',
          created_at: '2026-12-05T10:05:00Z',
        });
      }
      if (url === '/api/v1/resolution/link-1/split' && init?.method === 'POST') {
        return jsonResponse({
          id: 'link-1',
          canonical_entity_id: 'ent-sn-1',
          merged_entity_id: 'ent-me-1',
          source_system: 'manageengine',
          confidence: 0.9,
          match_signals: ['fqdn'],
          status: 'split',
          resolved_by: 'auto',
          created_at: '2026-12-05T09:00:00Z',
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAdmin();

    expect(await screen.findByText(/web-prod-01 \(dynatrace\)/)).toBeInTheDocument();
    expect(screen.getByText(/canonical ent-sn-1/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm same server' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/resolution/merge',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Split' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/resolution/link-1/split',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('switches to Audit Logs and renders untrusted metadata safely as text', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/v1/resolution/candidates') {
          return jsonResponse({ candidates: [], merge_links: [] });
        }
        if (url === '/api/v1/audit-logs') {
          return jsonResponse({
            audit_logs: [
              {
                id: 'aud-1',
                actor_id: 'admin@corp.local',
                action: 'sso.create',
                resource_type: 'sso_provider',
                resource_id: '<script>alert(1)</script>',
                created_at: '2026-12-05T11:00:00Z',
              },
            ],
          });
        }
        return jsonResponse({}, 404);
      }),
    );

    renderAdmin();
    await screen.findByText('No possible duplicate servers to review.');

    fireEvent.click(screen.getByRole('tab', { name: 'Audit Log' }));
    expect(await screen.findByText('admin@corp.local')).toBeInTheDocument();
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument();
  });

  it('switches to SSO Providers and creates a new OIDC provider', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/v1/resolution/candidates') {
        return jsonResponse({ candidates: [], merge_links: [] });
      }
      if (url === '/api/v1/sso/providers' && init?.method === 'POST') {
        return jsonResponse({
          id: 'sso-2',
          protocol: 'oidc',
          name: 'Airgap Keycloak',
          issuer: 'https://sso.airgap.local/realms/hb',
          audience: 'hummingbird-ui',
          enabled: true,
        });
      }
      if (url === '/api/v1/sso/providers') {
        return jsonResponse({
          providers: [
            {
              id: 'sso-1',
              protocol: 'saml',
              name: 'Corp ADFS',
              issuer: 'https://adfs.corp.local',
              audience: 'hummingbird',
              enabled: true,
            },
          ],
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAdmin();
    await screen.findByText('No possible duplicate servers to review.');

    fireEvent.click(screen.getByRole('tab', { name: 'Sign-in & Access' }));
    expect(await screen.findByText('Corp ADFS')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Provider Name'), {
      target: { value: 'Airgap Keycloak' },
    });
    fireEvent.change(screen.getByLabelText('Issuer'), {
      target: { value: 'https://sso.airgap.local/realms/hb' },
    });
    fireEvent.change(screen.getByLabelText('Audience'), {
      target: { value: 'hummingbird-ui' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add SSO Provider' }));

    expect(await screen.findByText('Airgap Keycloak')).toBeInTheDocument();
  });
});
