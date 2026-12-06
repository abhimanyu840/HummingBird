import { expect, test } from '@playwright/test';

test.describe('DataTable Infinite Scroll & States', () => {
  test('shows skeleton rows on slow load, paginates on scroll without spinners, and shows end-of-list', async ({
    page,
  }) => {
    await page.route('**/api/v1/hosts*', async (route) => {
      await new Promise((r) => setTimeout(r, 400));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          hosts: Array.from({ length: 120 }, (_, i) => ({
            host_id: `e2e-host-${String(i + 1).padStart(3, '0')}`,
            status: 'online',
            os: 'Linux 6.8',
            last_seen: '2026-12-06T08:00:00Z',
            metric_count: 500 + i,
          })),
        }),
      });
    });

    await page.goto('/#/hosts');
    await expect(page.getByTestId('datatable-skeleton-row').first()).toBeVisible();
    await expect(page.locator('[role="progressbar"]')).toHaveCount(0);

    await expect(page.getByText('e2e-host-001')).toBeVisible();

    const scroller = page.getByTestId('datatable-scroll');
    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });

    await expect(page.getByTestId('datatable-end')).toBeVisible();
  });

  test('renders empty and error+retry states cleanly', async ({ page }) => {
    await page.route('**/api/v1/hosts*', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Backend error' }),
      });
    });

    await page.goto('/#/hosts');
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();

    await page.unroute('**/api/v1/hosts*');
    await page.route('**/api/v1/hosts*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ hosts: [] }),
      });
    });

    await page.goto('about:blank');
    await page.goto('/#/hosts');
    await expect(page.getByText('No servers or devices reporting yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add your first server' })).toBeVisible();
  });
});
