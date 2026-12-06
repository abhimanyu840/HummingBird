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

const WIDTHS = [390, 768, 1440];

test.describe('Responsive Layout', () => {
  for (const width of WIDTHS) {
    test(`no horizontal overflow at ${width}px across all routes`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      for (const route of ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#root')).not.toBeEmpty();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `Horizontal overflow on ${route} at ${width}px`).toBe(false);
      }
    });
  }
});
