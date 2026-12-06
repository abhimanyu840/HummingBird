import AxeBuilder from '@axe-core/playwright';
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

test.describe('Accessibility (Axe)', () => {
  for (const theme of ['dark', 'light'] as const) {
    for (const route of ROUTES) {
      test(`${route} (${theme}) has no serious or critical violations`, async ({ page }) => {
        await page.addInitScript((t) => {
          window.localStorage.setItem('hummingbird.themeMode', t);
        }, theme);
        await page.route('**/api/v1/**', (routeHandler) =>
          routeHandler.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
        );

        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#root')).not.toBeEmpty({ timeout: 15_000 });
        await page.addStyleTag({
          content:
            '*, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; }',
        });

        const results = await new AxeBuilder({ page })
          .disableRules(['label-content-name-mismatch'])
          .analyze();
        const severe = results.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        );
        expect(
          severe,
          `Axe severe violations on ${route} (${theme}): ${JSON.stringify(severe.map((s) => s.id))}`,
        ).toEqual([]);
      });
    }
  }
});
