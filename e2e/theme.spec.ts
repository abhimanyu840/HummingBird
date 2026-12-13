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

  test('LoginPage renders light-theme surface and dark text when themeMode is light (U16-07)', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('hummingbird.themeMode', 'light');
    });
    await page.route('**/api/v1/**', (routeHandler) =>
      routeHandler.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
    );

    await page.goto('/#/login', { waitUntil: 'domcontentloaded' });
    const loginPage = page.getByTestId('login-page');
    await expect(loginPage).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    const { bg, color } = await loginPage.evaluate((el) => {
      const style = getComputedStyle(el);
      return { bg: style.backgroundColor, color: style.color };
    });

    // Must not remain dark-mode #050505 / #F3F5F7
    expect(bg).not.toBe('rgb(5, 5, 5)');
    expect(bg).not.toBe('rgba(0, 0, 0, 0)');
    expect(color).not.toBe('rgb(243, 245, 247)');
  });

  test('toggles global uiDensity Comfortable <-> Compact and persists across reload (U16-06)', async ({
    page,
  }) => {
    await page.goto('/#/overview', { waitUntil: 'domcontentloaded' });

    const shell = page.getByTestId('app-shell');
    await expect(shell).toHaveAttribute('data-density', 'comfortable');

    await page.getByRole('button', { name: 'Workspace authentication menu' }).click();
    await page.getByRole('menuitem', { name: /Density: Comfortable/i }).click();

    await expect(shell).toHaveAttribute('data-density', 'compact');
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(shell).toHaveAttribute('data-density', 'compact');
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');

    // Toggle back to comfortable
    await page.getByRole('button', { name: 'Workspace authentication menu' }).click();
    await page.getByRole('menuitem', { name: /Density: Compact/i }).click();
    await expect(shell).toHaveAttribute('data-density', 'comfortable');
  });

  test('renders dynamic whiteLabel brandName in shell branding and document.title (U16-11)', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'hummingbird.whiteLabelSettings',
        JSON.stringify({ brandName: 'Acme Observe' }),
      );
    });
    await page.route('**/api/v1/**', (routeHandler) =>
      routeHandler.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
    );

    await page.goto('/#/overview', { waitUntil: 'domcontentloaded' });
    const rail = page.getByRole('complementary', { name: 'Workspace navigation rail' });
    await expect(rail).toContainText('Acme Observe');
    await expect(rail).not.toContainText('Hummingbird');

    const header = page.locator('header').first();
    await expect(header).not.toContainText('Hummingbird');

    await expect(page).toHaveTitle(/Acme Observe/);
  });
});
