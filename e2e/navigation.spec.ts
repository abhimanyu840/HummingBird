import { expect, test } from '@playwright/test';

const NAV_LINKS = [
  { label: 'Command Center', hash: /#\/overview/ },
  { label: 'Service Topology', hash: /#\/topology/ },
  { label: 'Problems & RCA', hash: /#\/incidents/ },
  { label: 'Alert Policies', hash: /#\/alerts/ },
  { label: 'Monitored Estate', hash: /#\/hosts/ },
  { label: 'Performance', hash: /#\/metrics/ },
  { label: 'Log Stream', hash: /#\/logs/ },
  { label: 'Integrations Hub', hash: /#\/connections/ },
  { label: 'SLA & Governance', hash: /#\/admin/ },
];

test.describe('Navigation & Shell', () => {
  test('navigates all sidebar links, highlights active route, omits Demos, and renders 1 visible logo', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/overview');

    const nav = page.getByRole('navigation', { name: 'Primary sections' });
    await expect(nav).not.toContainText('Demos');
    await expect(page.getByRole('button', { name: 'Pitch Demo' })).toHaveCount(0);

    const logos = page.getByTestId('hummingbird-logo');
    const totalLogos = await logos.count();
    let visibleLogos = 0;
    for (let i = 0; i < totalLogos; i += 1) {
      if (await logos.nth(i).isVisible()) visibleLogos += 1;
    }
    expect(visibleLogos).toBe(1);

    for (const item of NAV_LINKS) {
      const link = nav.getByRole('link', { name: item.label });
      await link.click();
      await expect(page).toHaveURL(item.hash);
      await expect(link).toHaveAttribute('aria-current', 'page');
    }
  });
});
