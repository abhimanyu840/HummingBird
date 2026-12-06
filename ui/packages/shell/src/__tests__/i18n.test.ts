import { describe, expect, it, vi } from 'vitest';
import { BRAND_CONFIG } from '../config/brand';
import { enDictionary, t, useI18n } from '../i18n';
import { ApiError } from '../api/client';
import { acceptInvite, classifyAuthError, discoverSsoByEmail } from '../api/authApi';
import {
  authSlice,
  DEFAULT_DEV_TOKEN,
  expireSession,
  setAuthSession,
  setReauthRequired,
  signOut,
  touchSessionActivity,
} from '../store/authSlice';
import {
  setLanguage,
  setRememberDevice,
  setRememberedEmail,
  setTimezone,
  uiShellSlice,
} from '../store/uiShellSlice';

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

  it('authSlice tracks sessionExpiredReason, lastActivityAt, and reauthRequired', () => {
    const initial = authSlice.getInitialState();
    expect(initial.sessionExpiredReason).toBeNull();
    expect(initial.reauthRequired).toBe(false);

    const reauthState = authSlice.reducer(initial, setReauthRequired(true));
    expect(reauthState.reauthRequired).toBe(true);

    const expired = authSlice.reducer(reauthState, expireSession('Idle timeout'));
    expect(expired.token).toBe('');
    expect(expired.userLabel).toBe('Signed out');
    expect(expired.sessionExpiredReason).toBe('Idle timeout');
    expect(expired.reauthRequired).toBe(false);

    const restored = authSlice.reducer(
      expired,
      setAuthSession({
        token: 'hb_test_token',
        authMethod: 'oidc',
        userLabel: 'Ada Lovelace',
        role: 'operator',
        email: 'ada@example.com',
      }),
    );
    expect(restored.token).toBe('hb_test_token');
    expect(restored.sessionExpiredReason).toBeNull();
    expect(restored.reauthRequired).toBe(false);

    const touched = authSlice.reducer(
      { ...restored, lastActivityAt: 1000 },
      touchSessionActivity(),
    );
    expect(touched.lastActivityAt).toBeGreaterThan(1000);
  });

  it('uiShellSlice persists non-secret preferences and never stores bearer tokens', () => {
    window.localStorage.clear();
    const initial = uiShellSlice.getInitialState();

    const withLang = uiShellSlice.reducer(initial, setLanguage('en-GB'));
    expect(withLang.language).toBe('en-GB');
    expect(window.localStorage.getItem('hummingbird.language')).toBe('en-GB');

    const withTz = uiShellSlice.reducer(withLang, setTimezone('America/New_York'));
    expect(withTz.timezone).toBe('America/New_York');
    expect(window.localStorage.getItem('hummingbird.timezone')).toBe('America/New_York');

    const remembered = uiShellSlice.reducer(withTz, setRememberDevice(true));
    const withEmail = uiShellSlice.reducer(remembered, setRememberedEmail('ops@example.com'));
    expect(withEmail.rememberDevice).toBe(true);
    expect(withEmail.rememberedEmail).toBe('ops@example.com');
    expect(window.localStorage.getItem('hummingbird.rememberDevice')).toBe('true');
    expect(window.localStorage.getItem('hummingbird.rememberedEmail')).toBe('ops@example.com');

    const forgotten = uiShellSlice.reducer(withEmail, setRememberDevice(false));
    expect(forgotten.rememberDevice).toBe(false);
    expect(forgotten.rememberedEmail).toBe('');
    expect(window.localStorage.getItem('hummingbird.rememberedEmail')).toBeNull();
    expect(window.localStorage.getItem('hummingbird.token')).toBeNull();
  });

  it('authApi classifies auth errors and calls SSO discover / invite accept endpoints', async () => {
    expect(classifyAuthError(new ApiError(401, 'Unauthorized')).code).toBe('wrong_credentials');
    expect(classifyAuthError(new ApiError(423, 'Locked')).code).toBe('locked_account');
    expect(classifyAuthError(new ApiError(403, 'Forbidden')).code).toBe('no_permission');
    expect(classifyAuthError(new ApiError(410, 'Gone'), { flow: 'invite' }).code).toBe(
      'invite_invalid',
    );
    expect(classifyAuthError(new ApiError(502, 'Bad gateway'), { flow: 'sso' }).code).toBe(
      'sso_failed',
    );
    expect(classifyAuthError(new ApiError(401, 'Expired'), { flow: 'session' }).code).toBe(
      'expired_session',
    );

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/v1/auth/sso/discover') {
        return new Response(
          JSON.stringify({
            sso_configured: true,
            providers: [{ id: 'okta', name: 'Okta', protocol: 'oidc' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          token: 'hb_invite_tok',
          role: 'operator',
          email: 'new@example.com',
          tenant_id: 'default',
          display_name: 'New User',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const ssoRes = await discoverSsoByEmail('user@example.com');
    expect(ssoRes.sso_configured).toBe(true);
    expect(ssoRes.providers[0]?.id).toBe('okta');

    const inviteRes = await acceptInvite({ token: 'inv-123', display_name: 'New User' });
    expect(inviteRes.role).toBe('operator');
    expect(inviteRes.token).toBe('hb_invite_tok');
    vi.unstubAllGlobals();
  });

  it('en.json includes Phase U3 login, session, invite, and profile copy', () => {
    expect(enDictionary.login.promises).toHaveLength(3);
    expect(enDictionary.login.ssoCta).toBe('Continue with company SSO');
    expect(enDictionary.login.rememberDeviceTooltip).toContain('never saved');
    expect(enDictionary.login.errors.wrongCredentials.title).toBeTruthy();
    expect(enDictionary.login.errors.lockedAccount.title).toBeTruthy();
    expect(enDictionary.login.errors.ssoFailed.title).toBeTruthy();
    expect(enDictionary.login.errors.expiredSession.title).toBeTruthy();
    expect(enDictionary.login.errors.noPermission.title).toBeTruthy();
    expect(enDictionary.session.staySignedIn).toBe('Stay signed in');
    expect(enDictionary.invite.acceptCta).toBe('Accept invitation & sign in');
    expect(enDictionary.profile.personalApiTokens).toBe('Personal API tokens');
  });
});
