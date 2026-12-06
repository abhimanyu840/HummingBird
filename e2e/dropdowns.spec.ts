import { expect, test } from '@playwright/test';

test.describe('Dropdowns & Local Admin Menu', () => {
  test('custom Dropdown opens, selects with mouse & keyboard, closes on Esc/outside click, and stays inside viewport', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/metrics');

    const combo = page.getByRole('combobox').first();
    await combo.click();
    await expect(combo).toHaveAttribute('aria-expanded', 'true');

    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    const box = await listbox.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1440);
    expect(box!.y + box!.height).toBeLessThanOrEqual(900);

    // Keyboard navigation & selection
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(combo).toHaveAttribute('aria-expanded', 'false');

    // Reopen and close with Esc
    await combo.click();
    await expect(listbox).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(listbox).toBeHidden();

    // Reopen and close on outside click
    await combo.click();
    await expect(listbox).toBeVisible();
    await page.locator('header').click({ position: { x: 12, y: 12 } });
    await expect(listbox).toBeHidden();
  });

  test('Local admin menu width is compact (180px-260px) on desktop and mobile', async ({ page }) => {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/#/overview');

      const trigger = page.getByRole('button', { name: 'Workspace authentication menu' });
      await trigger.click();

      const menu = page.locator('[data-popover-open="true"]');
      await expect(menu).toBeVisible();
      const box = await menu.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(180);
      expect(box!.width).toBeLessThanOrEqual(260);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);

      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
    }
  });
});
