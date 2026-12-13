import { expect, test } from '@playwright/test';

const AIRGAP_ROUTES = ['/#/', '/#/hosts', '/#/problems', '/#/topology', '/#/admin'];

function isAllowedAirgapUrl(rawUrl: string): boolean {
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
    return true;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

test.describe('Air-Gap Zero-External-Request Verification (U18-09)', () => {
  for (const routePath of AIRGAP_ROUTES) {
    test(`${routePath} makes zero external network requests`, async ({ page }) => {
      const externalRequests: string[] = [];

      page.on('request', (req) => {
        const url = req.url();
        if (!isAllowedAirgapUrl(url)) {
          externalRequests.push(url);
        }
      });

      await page.route('**/api/v1/**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            tenant_id: 'default',
            hosts: [],
            incidents: [],
            nodes: [],
            edges: [],
            items: [],
          }),
        }),
      );

      await page.goto(routePath, { waitUntil: 'networkidle' });
      await expect(page.locator('#root')).not.toBeEmpty({ timeout: 15_000 });
      expect(externalRequests).toEqual([]);
    });
  }
});
