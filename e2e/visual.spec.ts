import { expect, test } from '@playwright/test';

const MAIN_ROUTES = [
  { name: 'login', path: '/#/login' },
  { name: 'overview', path: '/#/overview' },
  { name: 'alerts', path: '/#/alerts' },
  { name: 'hosts', path: '/#/hosts' },
  { name: 'admin', path: '/#/admin' },
];

test.describe('Visual Regression', () => {
  for (const theme of ['dark', 'light'] as const) {
    for (const route of MAIN_ROUTES) {
      test(`${route.name} (${theme}) matches visual snapshot`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.addInitScript((t) => {
          window.localStorage.setItem('hummingbird.themeMode', t);
        }, theme);
        await page.route('**/api/v1/**', (routeHandler) =>
          routeHandler.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
        );

        await page.goto(route.path, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#root')).not.toBeEmpty();

        await page.addStyleTag({
          content:
            '.hb-ambient-bg, .hb-login-aurora, .hb-svg-pulse { visibility: hidden !important; animation: none !important; }',
        });

        await expect(page).toHaveScreenshot(`${route.name}-${theme}.png`, {
          animations: 'disabled',
          maxDiffPixelRatio: 0.03,
        });
      });
    }
  }
});
