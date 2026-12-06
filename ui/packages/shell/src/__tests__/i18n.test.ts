import { describe, expect, it } from 'vitest';
import { BRAND_CONFIG } from '../config/brand';
import { enDictionary, t, useI18n } from '../i18n';
import { authSlice, DEFAULT_DEV_TOKEN, signOut } from '../store/authSlice';

describe('@hummingbird/shell i18n, brand config, and authSlice role', () => {
  it('t() resolves dot paths, interpolates {{vars}}, and falls back to the key for unknown paths', () => {
    expect(t('nav.home')).toBe('Home');
    expect(t('title.format', { page: 'Home', product: BRAND_CONFIG.name })).toBe(
      'Home · Hummingbird',
    );
    expect(t('nonexistent.key.path')).toBe('nonexistent.key.path');

    const hook = useI18n();
    expect(hook.t('common.workspace')).toBe('Workspace');
    expect(hook.dictionary).toBe(enDictionary);
  });

  it('en.json includes navigation labels, Section 3.2 strings, glossary terms, and scope statements', () => {
    expect(enDictionary.nav.servers).toBe('Servers & Devices');
    expect(enDictionary.nav.serviceMap).toBe('Service Map');
    expect(enDictionary.nav.problems).toBe('Problems');
    expect(enDictionary.nav.integrations).toBe('Add Data / Integrations');

    expect(enDictionary.common.live).toBe('Live');
    expect(enDictionary.common.history).toBe('History');
    expect(enDictionary.common.likelyCause).toBe('Likely cause');
    expect(enDictionary.common.howWeKnow).toBe('How we know');
    expect(enDictionary.common.possibleDuplicateServers).toBe('Possible duplicate servers');
    expect(enDictionary.common.inventoryCheck).toBe('Inventory check');
    expect(enDictionary.common.remoteMonitoring).toBe(
      'Remote monitoring (no software on the server)',
    );

    expect(enDictionary.scope.promises).toHaveLength(3);
    expect(enDictionary.scope.nonGoals).toHaveLength(4);

    const termNames = enDictionary.glossary.terms.map((item) => item.term);
    for (const requiredTerm of [
      'Agent',
      'Remote monitoring',
      'Workspace',
      'Likely cause',
      'Inventory check',
      'Possible duplicate servers',
      'Live vs History',
      'PromQL',
      'SLO',
      'mTLS',
    ]) {
      expect(termNames).toContain(requiredTerm);
    }
  });

  it('BRAND_CONFIG provides product name, tagline, and offline SVG favicon', () => {
    expect(BRAND_CONFIG.name).toBe('Hummingbird');
    expect(BRAND_CONFIG.tagline.length).toBeGreaterThan(10);
    expect(BRAND_CONFIG.faviconDataUri).toMatch(/^data:image\/svg\+xml,/);
    expect(BRAND_CONFIG.faviconDataUri).toContain('viewBox');
  });

  it('authSlice defaults to admin for DEFAULT_DEV_TOKEN and resets to viewer on signOut', () => {
    const initial = authSlice.getInitialState();
    expect(initial.token).toBe(DEFAULT_DEV_TOKEN);
    expect(initial.userLabel).toBe('Local Admin');
    expect(initial.role).toBe('admin');

    const signedOut = authSlice.reducer(initial, signOut());
    expect(signedOut.token).toBe('');
    expect(signedOut.role).toBe('viewer');
  });
});
