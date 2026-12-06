import { expect, test } from '@playwright/test';

const ROUTES = [
  '/#/login',
  '/#/overview',
  '/#/topology',
  '/#/incidents',
  '/#/alerts',
  '/#/hosts',
  '/#/metrics',
  '/#/logs',
  '/#/connections',
  '/#/admin',
];

test.describe('Console & Network Health', () => {
  test('no route logs console errors or failed requests', async ({ page }) => {
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
    );

    const errors: string[] = [];
    const failed: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      errors.push(err.message);
    });
    page.on('requestfailed', (req) => {
      failed.push(`${req.method()} ${req.url()}`);
    });

    for (const route of ROUTES) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#root')).not.toBeEmpty();
    }

    expect(errors, `Console errors: ${errors.join('; ')}`).toEqual([]);
    expect(failed, `Failed requests: ${failed.join('; ')}`).toEqual([]);
  });
});
