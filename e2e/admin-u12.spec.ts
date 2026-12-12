import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const MOCK_API_ROUTES = async (page: import('@playwright/test').Page) => {
  await page.route('**/api/v1/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/api/v1/resolution/candidates')) {
      return route.fulfill({ json: { candidates: [], merge_links: [] } });
    }
    if (url.includes('/api/v1/audit-logs')) {
      return route.fulfill({ json: { audit_logs: [] } });
    }
    if (url.includes('/api/v1/sso/providers')) {
      return route.fulfill({ json: [] });
    }
    if (url.includes('/api/v1/auth/invites')) {
      return route.fulfill({ json: [] });
    }
    if (url.includes('/api/v1/admin/tokens')) {
      return route.fulfill({ json: [] });
    }
    if (url.includes('/api/v1/admin/users')) {
      return route.fulfill({ json: [] });
    }
    if (url.includes('/api/v1/admin/tenants')) {
      return route.fulfill({ json: [] });
    }
    if (url.includes('/api/v1/admin/privacy/egress-check')) {
      return route.fulfill({
        json: {
          air_gapped: true,
          external_egress_blocked: true,
          ai_endpoint: 'http://localhost:11434',
          warnings: [],
          checked_at: '2026-12-12T00:00:00Z',
        },
      });
    }
    return route.fulfill({ json: {} });
  });
};

test.describe('Phase 33 Admin Console (U12-01..U12-13)', () => {
  test('renders all 4 /admin/* routes with zero external network requests and passes Axe a11y', async ({
    page,
  }) => {
    const externalRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (
        url.startsWith('http://') ||
        url.startsWith('https://')
      ) {
        const parsed = new URL(url);
        if (
          parsed.hostname !== 'localhost' &&
          parsed.hostname !== '127.0.0.1'
        ) {
          externalRequests.push(url);
        }
      }
    });

    await MOCK_API_ROUTES(page);

    await page.goto('/#/admin/users');
    await expect(page.getByRole('heading', { name: /Users & Teams/i })).toBeVisible();

    await page.goto('/#/admin/privacy');
    await expect(page.getByText(/Data never leaves/i)).toBeVisible();

    await page.goto('/#/admin/audit');
    await expect(page.getByRole('heading', { name: /Audit Log/i })).toBeVisible();

    await page.goto('/#/admin/settings');
    await expect(page.getByRole('heading', { name: /Workspace settings/i })).toBeVisible();

    expect(externalRequests).toEqual([]);

    const a11yResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(a11yResults.violations).toEqual([]);
  });
});
