import { expect, test } from '@playwright/test';

test.describe('Authentication', () => {
  test('shows validation error on empty API token and signs in with valid token', async ({ page }) => {
    await page.goto('/#/login');

    await page.getByRole('tab', { name: /API token/i }).click();
    const tokenInput = page.getByLabel(/Bearer token/i);
    await tokenInput.fill('');
    await page.getByRole('button', { name: /Sign in with API token/i }).click();

    await expect(page.getByRole('alert')).toBeVisible();

    await tokenInput.fill('hb_e2e_test_token_123');
    await page.getByRole('button', { name: /Sign in with API token/i }).click();

    await expect(page).toHaveURL(/#\/metrics/);
    await expect(page.getByTestId('app-shell')).toBeVisible();
  });

  test('logs out via Local Admin menu and navigates to login', async ({ page }) => {
    await page.goto('/#/overview');

    await page.getByRole('button', { name: 'Workspace authentication menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();

    await expect(page).toHaveURL(/#\/login/);
    await expect(page.getByTestId('login-page')).toBeVisible();
  });

  test('configures an LDAP server in UI and signs in via LDAP', async ({ page }) => {
    await page.goto('/#/login');
    await page.getByRole('tab', { name: 'LDAP' }).click();
    const setupButton = page.getByRole('button', { name: /Setup LDAP server/i });
    if (await setupButton.isVisible()) {
      await setupButton.click();
    }

    await page.getByLabel('LDAP Server Name').fill('Corp Directory');
    await page.getByLabel('LDAP Host').fill('ldap.corp.local');
    await page.getByLabel('LDAP Port').fill('636');
    await page.getByLabel('LDAP Base DN').fill('dc=corp,dc=local');
    await page.getByRole('button', { name: /Save LDAP Server/i }).click();

    await page.getByLabel('LDAP Username').fill('alice.ops');
    await page.getByLabel('LDAP Password').fill('ldap-demo-pass');
    await page.getByRole('button', { name: /Sign in with LDAP/i }).click();

    await expect(page).toHaveURL(/#\/metrics/);
    await expect(page.getByTestId('app-shell')).toBeVisible();
  });
});
