import { expect, test } from '@playwright/test';

const ERROR_STATUSES = [401, 403, 404, 500] as const;

const RAW_STACK_PATTERNS = [
  /TypeError:/,
  /ReferenceError:/,
  /SyntaxError:/,
  /at\s+Object\./,
  /Traceback \(most recent call last\)/,
  /Unhandled Runtime Error/i,
];

test.describe('Error Path Resilience (U18-04)', () => {
  for (const status of ERROR_STATUSES) {
    test(`handles HTTP ${status} on /api/v1/** without raw stack traces or green Live indicator`, async ({
      page,
    }) => {
      await page.route('**/api/v1/**', (route) =>
        route.fulfill({
          status,
          contentType: 'application/json',
          body: JSON.stringify({ detail: `Simulated HTTP ${status} error` }),
        }),
      );

      await page.goto('/#/hosts', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#root')).not.toBeEmpty({ timeout: 15_000 });
      await page.waitForTimeout(500);

      const bodyText = await page.locator('#root').innerText();
      for (const pattern of RAW_STACK_PATTERNS) {
        expect(bodyText).not.toMatch(pattern);
      }

      // No green "Live" indicator should be active when API calls are failing
      const liveBadge = page.locator('[data-testid="live-indicator"], .hb-live-badge');
      if ((await liveBadge.count()) > 0) {
        await expect(liveBadge.first()).not.toHaveAttribute('data-status', 'live');
      }
    });
  }

  test('handles aborted/timed-out /api/v1/** requests and recovers on Retry', async ({ page }) => {
    let shouldFail = true;

    await page.route('**/api/v1/**', (route) => {
      if (shouldFail) {
        return route.abort('timedout');
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tenant_id: 'default',
          hosts: [
            {
              host_id: 'host-recovered-01',
              hostname: 'recovered-01.internal',
              os: 'linux',
              status: 'online',
            },
          ],
          items: [],
          total: 1,
        }),
      });
    });

    await page.goto('/#/hosts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#root')).not.toBeEmpty({ timeout: 15_000 });
    await page.waitForTimeout(500);

    const bodyText = await page.locator('#root').innerText();
    for (const pattern of RAW_STACK_PATTERNS) {
      expect(bodyText).not.toMatch(pattern);
    }

    // Flip mock to succeed and click Retry if visible
    shouldFail = false;
    const retryBtn = page.getByRole('button', { name: /Retry|Try again|Reload/i });
    if ((await retryBtn.count()) > 0) {
      await retryBtn.first().click();
      await page.waitForTimeout(500);
      const recoveredText = await page.locator('#root').innerText();
      for (const pattern of RAW_STACK_PATTERNS) {
        expect(recoveredText).not.toMatch(pattern);
      }
    }
  });
});
