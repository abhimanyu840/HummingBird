import { expect, test } from '@playwright/test';

test.describe('Theme Toggle', () => {
  test('toggles dark/light theme, persists across reload, and sets data-theme before hydration', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (!window.localStorage.getItem('hummingbird.themeMode')) {
        window.localStorage.setItem('hummingbird.themeMode', 'dark');
      }
    });
    await page.goto('/#/overview');

    const shell = page.getByTestId('app-shell');
    await expect(shell).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('button', { name: 'Workspace authentication menu' }).click();
    await page.getByRole('menuitem', { name: 'Switch to light theme' }).click();
    await expect(shell).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(shell).toHaveAttribute('data-theme', 'light');
  });
});
