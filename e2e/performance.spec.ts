import { expect, test } from '@playwright/test';

function buildManyHosts(count: number) {
  const hosts = new Array(count);
  for (let i = 0; i < count; i += 1) {
    hosts[i] = {
      host_id: `host-${i}`,
      hostname: `node-${i}.prod.internal`,
      os: i % 2 === 0 ? 'linux' : 'windows',
      status: i % 10 === 0 ? 'stale' : 'online',
      cpu_pct: (i % 95) + 1,
      mem_pct: (i % 85) + 5,
      agent_version: '2.3.0',
      last_seen: '2026-12-13T09:00:00Z',
    };
  }
  return hosts;
}

function buildLargeTopology(nodeCount: number) {
  const nodes = new Array(nodeCount);
  const edges = new Array(nodeCount - 1);
  for (let i = 0; i < nodeCount; i += 1) {
    nodes[i] = {
      id: `node-${i}`,
      label: `svc-${i}`,
      type: i % 3 === 0 ? 'database' : 'service',
      status: i % 15 === 0 ? 'degraded' : 'healthy',
    };
    if (i > 0) {
      edges[i - 1] = {
        id: `edge-${i}`,
        source: `node-${Math.floor((i - 1) / 3)}`,
        target: `node-${i}`,
        type: 'calls',
      };
    }
  }
  return { nodes, edges };
}

test.describe('Performance & Scale Budgets (U18-05)', () => {
  test('10,000+ row DataTable virtualizes DOM rows (< 100 <tr> rendered)', async ({ page }) => {
    const hosts = buildManyHosts(10_000);
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tenant_id: 'default',
          hosts,
          items: hosts,
          total: hosts.length,
        }),
      }),
    );

    await page.goto('/#/hosts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#root')).not.toBeEmpty({ timeout: 15_000 });
    await page.waitForTimeout(500);

    const rowCount = await page.locator('tbody tr').count();
    expect(rowCount).toBeLessThan(100);
  });

  test('500+ node topology renders on #/topology without crash or freeze', async ({ page }) => {
    const topo = buildLargeTopology(520);
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tenant_id: 'default',
          ...topo,
        }),
      }),
    );

    await page.goto('/#/topology', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#root')).not.toBeEmpty({ timeout: 15_000 });
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 15_000 });
  });

  test('initial route does not fetch vendor-babylon and stays within Navigation Timing budget', async ({
    page,
  }) => {
    const requestedUrls: string[] = [];
    page.on('request', (req) => requestedUrls.push(req.url()));

    await page.route('**/api/v1/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ tenant_id: 'default', hosts: [], items: [] }),
      }),
    );

    await page.goto('/#/overview', { waitUntil: 'load' });
    await expect(page.locator('#root')).not.toBeEmpty({ timeout: 15_000 });

    const babylonRequests = requestedUrls.filter((u) => u.toLowerCase().includes('babylon'));
    expect(babylonRequests).toHaveLength(0);

    const navTimingMs = await page.evaluate(() => {
      const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      return entry ? entry.domContentLoadedEventEnd - entry.startTime : 0;
    });
    expect(navTimingMs).toBeLessThan(10_000);
  });
});
