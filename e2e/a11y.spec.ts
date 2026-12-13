import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ROUTES = [
  '/#/login',
  '/#/invite?token=a11y-preview&role=viewer',
  '/#/overview',
  '/#/topology',
  '/#/incidents',
  '/#/alerts',
  '/#/hosts',
  '/#/metrics',
  '/#/logs',
  '/#/connections',
  '/#/dashboards',
  '/#/reports',
  '/#/slos',
  '/#/admin',
  '/#/help',
  '/#/status',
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
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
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

  test('/#/login supports logical keyboard Tab navigation across sign-in controls', async ({ page }) => {
    await page.goto('/#/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('login-page')).toBeVisible();

    const visitedLabels: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Tab');
      const label = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return '';
        return (
          el.getAttribute('aria-label') ||
          el.textContent?.trim() ||
          el.getAttribute('placeholder') ||
          el.tagName
        );
      });
      if (label) {
        visitedLabels.push(label);
      }
    }

    expect(visitedLabels.some((l) => /Continue with company SSO/i.test(l))).toBe(true);
    expect(visitedLabels.some((l) => /you@company\.com|INPUT/i.test(l))).toBe(true);
    expect(visitedLabels.some((l) => /Advanced/i.test(l))).toBe(true);
  });

  test('respects prefers-reduced-motion: reduce with zero severe axe violations and disabled animations', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/v1/**', (routeHandler) =>
      routeHandler.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
    );

    await page.goto('/#/overview', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#root')).not.toBeEmpty({ timeout: 15_000 });

    const matchesReduced = await page.evaluate(
      () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
    expect(matchesReduced).toBe(true);

    const railTransition = await page
      .getByRole('complementary', { name: 'Workspace navigation rail' })
      .evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(parseFloat(railTransition)).toBeLessThanOrEqual(0.001);

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .disableRules(['label-content-name-mismatch'])
      .analyze();
    const severe = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    );
    expect(severe).toEqual([]);
  });
});
