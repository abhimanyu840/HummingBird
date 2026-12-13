import { expect, test } from '@playwright/test';

test.describe('Phase 41: SaaS-Grade Completeness (U20)', () => {
  test('navigates /status read-only stakeholder page without edit controls', async ({ page }) => {
    await page.goto('/#/status');
    await expect(page.getByRole('heading', { name: /Platform Status/i })).toBeVisible();
    await expect(page.getByText(/All Systems Operational/i)).toBeVisible();
    await expect(page.getByText(/Ingestion Gateway/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Edit|Delete|Save/i })).toHaveCount(0);
  });

  test('renders Admin Usage & Quotas and Config Promotion dry-run UI', async ({ page }) => {
    await page.goto('/#/admin/settings');
    await expect(page.getByRole('heading', { name: /Usage & Quotas/i })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Hosts' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Configuration Promotion/i }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /Export Config Bundle/i })).toBeVisible();
  });
});
