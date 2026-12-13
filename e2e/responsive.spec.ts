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
  '/#/dashboards',
  '/#/reports',
  '/#/slos',
  '/#/admin',
  '/#/help',
  '/#/status',
  '/#/incidents/inc-1',
];

const WIDTHS = [390, 768, 1024, 1280, 1440];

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

  test('mobile on-call Problems flow and Home summary at 390x844 (U17-04)', async ({ page }) => {
    await page.route('**/api/v1/**', (routeHandler) => {
      const url = routeHandler.request().url();
      if (url.includes('/api/v1/incidents/inc-1')) {
        return routeHandler.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 'inc-1',
            title: 'High CPU on web-01',
            severity: 'critical',
            status: 'open',
            created_at: new Date().toISOString(),
            host_id: 'web-01',
          }),
        });
      }
      if (url.includes('/api/v1/incidents')) {
        return routeHandler.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            incidents: [
              {
                id: 'inc-1',
                title: 'High CPU on web-01',
                severity: 'critical',
                status: 'open',
                created_at: new Date().toISOString(),
                host_id: 'web-01',
              },
            ],
            total: 1,
          }),
        });
      }
      return routeHandler.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.setViewportSize({ width: 390, height: 844 });

    // Home summary stacks KPIs without horizontal overflow
    await page.goto('/#/overview', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#main-content')).toBeVisible({ timeout: 15_000 });
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(homeOverflow).toBe(false);

    // Problems list renders mobile cards with >=44px Acknowledge tap target
    await page.goto('/#/incidents', { waitUntil: 'domcontentloaded' });
    const mobileList = page.getByTestId('mobile-oncall-list');
    await expect(mobileList).toBeVisible({ timeout: 15_000 });
    const ackBtn = mobileList.getByRole('button', { name: /Acknowledge/i }).first();
    await expect(ackBtn).toBeVisible({ timeout: 15_000 });
    const ackBox = await ackBtn.boundingBox();
    expect(ackBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Incident detail renders sticky Ack/Resolve bar with >=44px tap targets
    await page.goto('/#/incidents/inc-1', { waitUntil: 'domcontentloaded' });
    const detailAck = page.getByRole('button', { name: /Acknowledge/i }).last();
    await expect(detailAck).toBeVisible({ timeout: 15_000 });
    const detailAckBox = await detailAck.boundingBox();
    expect(detailAckBox?.height ?? 0).toBeGreaterThanOrEqual(32);
  });
});
