import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  HummingbirdLogo,
  Icon,
  Input,
  Select,
  StatusPill,
} from '@hummingbird/design-system';
import { tokens } from '@hummingbird/design-system/tokens.stylex';
import { DEFAULT_DEV_TOKEN, setAuthSession, setSignInModalOpen } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/store';
import {
  addLdapServer,
  resolveTheme,
  setActiveTenantId,
  setThemeMode,
} from '../store/uiShellSlice';

type LoginTab = 'oidc' | 'saml' | 'ldap' | 'token';

const styles = stylex.create({
  page: {
    minHeight: '100vh',
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, 0.95fr)',
    backgroundColor: tokens.bgCanvas,
    color: tokens.textPrimary,
    fontFamily: tokens.fontSans,
    '@media (max-width: 960px)': {
      gridTemplateColumns: 'minmax(0, 1fr)',
    },
  },
  hero: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: tokens.spaceLg,
    paddingBlock: '36px',
    paddingInline: '44px',
    backgroundColor: '#050505',
    color: '#F3F5F7',
    borderRightWidth: '1px',
    borderRightStyle: 'solid',
    borderRightColor: tokens.borderSubtle,
    overflow: 'hidden',
    '@media (max-width: 960px)': {
      paddingBlock: '24px',
      paddingInline: '24px',
      borderRightWidth: 0,
      borderBottomWidth: '1px',
      borderBottomStyle: 'solid',
      borderBottomColor: tokens.borderSubtle,
    },
  },
  heroBrand: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  heroWordmark: {
    fontSize: '21px',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    color: '#F3F5F7',
  },
  heroCopy: {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    maxWidth: '520px',
  },
  heroTitle: {
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
    fontSize: '38px',
    lineHeight: 1.12,
    fontWeight: 700,
    letterSpacing: '-0.03em',
    color: '#F3F5F7',
  },
  heroHighlight: {
    color: '#14B8A6',
  },
  heroSubtitle: {
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
    fontSize: '15px',
    lineHeight: 1.5,
    color: '#B8C0CC',
  },
  statGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gap: tokens.spaceMd,
    paddingBlock: '8px',
  },
  statCard: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    paddingRight: '10px',
    borderRightWidth: '1px',
    borderRightStyle: 'solid',
    borderRightColor: 'rgba(139, 148, 163, 0.24)',
  },
  statCardLast: {
    borderRightWidth: 0,
  },
  statIcon: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#14B8A6',
    flexShrink: 0,
  },
  statValue: {
    fontSize: '18px',
    fontWeight: 700,
    fontFamily: tokens.fontMono,
    fontVariantNumeric: 'tabular-nums',
    color: '#F3F5F7',
  },
  statLabel: {
    fontSize: '12px',
    color: '#8B94A3',
  },
  diagramBox: {
    width: '100%',
    maxWidth: '520px',
    borderRadius: tokens.radiusMd,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'rgba(42, 47, 56, 0.9)',
    backgroundColor: 'rgba(18, 20, 23, 0.7)',
    paddingBlock: '12px',
    paddingInline: '12px',
  },
  trustBar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '12px',
    paddingBlock: '10px',
    paddingInline: '14px',
    borderRadius: tokens.radiusMd,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'rgba(42, 47, 56, 0.9)',
    backgroundColor: 'rgba(18, 20, 23, 0.85)',
    fontSize: '11px',
    fontFamily: tokens.fontMono,
    color: '#8B94A3',
  },
  trustDivider: {
    color: '#3A414D',
  },
  authColumn: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    paddingBlock: '28px',
    paddingInline: '48px',
    backgroundColor: tokens.bgSurface,
    '@media (max-width: 960px)': {
      paddingBlock: '24px',
      paddingInline: '24px',
    },
  },
  authTopRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '12px',
    fontSize: '12px',
    color: tokens.textMuted,
  },
  themeToggleBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '30px',
    height: '30px',
    borderRadius: tokens.radiusSm,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderSubtle,
    backgroundColor: tokens.bgSurfaceElevated,
    color: tokens.textSecondary,
    cursor: 'pointer',
    ':hover': {
      color: tokens.textPrimary,
      backgroundColor: tokens.bgSurfaceHover,
    },
  },
  authBox: {
    width: '100%',
    maxWidth: '420px',
    marginTop: 'auto',
    marginRight: 'auto',
    marginBottom: 'auto',
    marginLeft: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceMd,
  },
  authTitle: {
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
    fontSize: '28px',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    color: tokens.textPrimary,
  },
  authSubtitle: {
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
    fontSize: '14px',
    color: tokens.textSecondary,
  },
  segmentedTabs: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: '4px',
    paddingTop: '4px',
    paddingRight: '4px',
    paddingBottom: '4px',
    paddingLeft: '4px',
    borderRadius: tokens.radiusSm,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderSubtle,
    backgroundColor: tokens.bgInput,
  },
  segmentedTab: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    paddingBlock: '8px',
    paddingInline: '8px',
    borderRadius: '4px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    color: tokens.textMuted,
    fontSize: '12px',
    fontWeight: 600,
    fontFamily: tokens.fontSans,
    cursor: 'pointer',
    ':hover': {
      color: tokens.textPrimary,
      backgroundColor: tokens.bgSurfaceHover,
    },
  },
  segmentedTabActive: {
    backgroundColor: tokens.accentSoft,
    borderColor: tokens.accentPrimary,
    color: tokens.accentPrimary,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceMd,
  },
  fieldWrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  ldapHeaderRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    flexWrap: 'wrap',
  },
  ldapSetupCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    paddingBlock: '12px',
    paddingInline: '12px',
    borderRadius: tokens.radiusSm,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderSubtle,
    backgroundColor: tokens.bgSurfaceElevated,
  },
  ldapSetupGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '8px',
    '@media (max-width: 600px)': {
      gridTemplateColumns: 'minmax(0, 1fr)',
    },
  },
  ldapCheckboxRow: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '12px',
    color: tokens.textSecondary,
    cursor: 'pointer',
  },
  fieldLabel: {
    fontSize: '12px',
    fontWeight: 600,
    color: tokens.textSecondary,
  },
  primaryCta: {
    width: '100%',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    paddingBlock: '10px',
    paddingInline: '16px',
    borderRadius: tokens.radiusSm,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.accentPrimary,
    backgroundColor: tokens.accentPrimary,
    color: tokens.textOnAccent,
    fontSize: '14px',
    fontWeight: 600,
    fontFamily: tokens.fontSans,
    cursor: 'pointer',
    transitionProperty: 'background-color, transform, box-shadow',
    transitionDuration: '150ms',
    transitionTimingFunction: 'ease-out',
    ':hover': {
      backgroundColor: tokens.accentPrimaryHover,
      transform: 'translateY(-1px)',
      boxShadow: '0 8px 20px rgba(20, 184, 166, 0.25)',
    },
    ':active': {
      transform: 'scale(0.985)',
    },
  },
  orRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    fontSize: '11px',
    fontWeight: 600,
    color: tokens.textMuted,
  },
  orLine: {
    flexGrow: 1,
    height: '1px',
    backgroundColor: tokens.borderSubtle,
  },
  secondaryBtn: {
    width: '100%',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    paddingBlock: '9px',
    paddingInline: '14px',
    borderRadius: tokens.radiusSm,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderStrong,
    backgroundColor: tokens.bgSurfaceElevated,
    color: tokens.textPrimary,
    fontSize: '13px',
    fontWeight: 600,
    fontFamily: tokens.fontSans,
    cursor: 'pointer',
    ':hover': {
      backgroundColor: tokens.bgSurfaceHover,
    },
  },
  rememberRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceSm,
    fontSize: '12px',
    color: tokens.textSecondary,
  },
  checkboxLabel: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    cursor: 'pointer',
  },
  linkAction: {
    borderWidth: 0,
    borderStyle: 'none',
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    paddingBlock: 0,
    paddingInline: 0,
    color: tokens.accentSecondary,
    fontSize: '12px',
    fontWeight: 600,
    fontFamily: tokens.fontSans,
    cursor: 'pointer',
  },
  demoCard: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceMd,
    paddingBlock: '12px',
    paddingInline: '14px',
    borderRadius: tokens.radiusMd,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.accentSecondary,
    backgroundColor: tokens.accentSecondarySoft,
  },
  demoTitle: {
    fontSize: '13px',
    fontWeight: 600,
    color: tokens.textPrimary,
  },
  demoSub: {
    fontSize: '12px',
    color: tokens.textMuted,
  },
  errorText: {
    paddingBlock: '8px',
    paddingInline: '12px',
    borderRadius: tokens.radiusSm,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.statusCrit,
    backgroundColor: tokens.statusCritSoft,
    color: tokens.statusCrit,
    fontSize: '12px',
  },
  authFooter: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '12px',
    fontSize: '12px',
    color: tokens.textMuted,
  },
});

export function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const baseId = useId();
  const currentToken = useAppSelector((s) => s.auth.token);
  const themeMode = useAppSelector((s) => s.uiShell.themeMode);
  const systemTheme = useAppSelector((s) => s.uiShell.systemTheme);
  const ldapServers = useAppSelector((s) => s.uiShell.ldapServers);
  const resolved = resolveTheme(themeMode, systemTheme);

  const [tab, setTab] = useState<LoginTab>('oidc');
  const [workEmail, setWorkEmail] = useState('');
  const [samlPayload, setSamlPayload] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [selectedLdapId, setSelectedLdapId] = useState<string>(() => ldapServers[0]?.id ?? '');
  const [ldapUsername, setLdapUsername] = useState('');
  const [ldapPassword, setLdapPassword] = useState('');
  const [ldapSetupOpen, setLdapSetupOpen] = useState(() => ldapServers.length === 0);
  const [ldapName, setLdapName] = useState('Corp Active Directory');
  const [ldapHost, setLdapHost] = useState('ldap.corp.local');
  const [ldapPort, setLdapPort] = useState('636');
  const [ldapUseTls, setLdapUseTls] = useState(true);
  const [ldapBaseDn, setLdapBaseDn] = useState('dc=corp,dc=local');
  const [ldapBindDn, setLdapBindDn] = useState('cn=readonly,dc=corp,dc=local');
  const [ldapUserFilter, setLdapUserFilter] = useState('(uid={{username}})');
  const [rememberDevice, setRememberDevice] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeLdapServer =
    ldapServers.find((s) => s.id === selectedLdapId) ?? ldapServers[0] ?? null;

  const handleSaveLdapServer = () => {
    setErrorMessage(null);
    const name = ldapName.trim();
    const host = ldapHost.trim();
    const baseDn = ldapBaseDn.trim();
    const portNum = Number.parseInt(ldapPort, 10);
    if (!name || !host || !baseDn || Number.isNaN(portNum) || portNum < 1 || portNum > 65535) {
      setErrorMessage('Enter a valid LDAP server name, host, port (1-65535), and Base DN.');
      return;
    }
    const id = `ldap-${Date.now().toString(36)}`;
    dispatch(
      addLdapServer({
        id,
        name,
        host,
        port: portNum,
        useTls: ldapUseTls,
        baseDn,
        bindDn: ldapBindDn.trim(),
        userFilter: ldapUserFilter.trim() || '(uid={{username}})',
        enabled: true,
      }),
    );
    setSelectedLdapId(id);
    setLdapSetupOpen(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (tab === 'oidc') {
      const label = workEmail.trim() || 'Enterprise SSO User';
      dispatch(
        setAuthSession({
          token: currentToken || DEFAULT_DEV_TOKEN,
          authMethod: 'oidc',
          userLabel: label,
        }),
      );
      navigate('/metrics');
      return;
    }

    if (tab === 'token') {
      const trimmed = tokenInput.trim();
      if (!trimmed) {
        setErrorMessage('Enter an API bearer token to sign in.');
        return;
      }
      dispatch(
        setAuthSession({
          token: trimmed,
          authMethod: 'token',
          userLabel: 'API Token User',
        }),
      );
      navigate('/metrics');
      return;
    }

    if (tab === 'ldap') {
      if (!activeLdapServer) {
        setErrorMessage('Configure and save an LDAP server first.');
        setLdapSetupOpen(true);
        return;
      }
      if (!activeLdapServer.enabled) {
        setErrorMessage(`LDAP server "${activeLdapServer.name}" is disabled.`);
        return;
      }
      const user = ldapUsername.trim();
      if (!user || !ldapPassword) {
        setErrorMessage('Enter both LDAP username and password.');
        return;
      }
      dispatch(
        setAuthSession({
          token: currentToken || DEFAULT_DEV_TOKEN,
          authMethod: 'ldap',
          userLabel: `${user} (${activeLdapServer.name})`,
        }),
      );
      navigate('/metrics');
      return;
    }

    const assertion = samlPayload.trim();
    if (!assertion) {
      setErrorMessage('Paste a Base64-encoded SAML 2.0 assertion response.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/enterprise/sso/saml/exchange', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ saml_response_b64: assertion }),
      });

      if (!res.ok) {
        setErrorMessage(`SAML authentication failed (HTTP ${res.status}).`);
        return;
      }

      const data = (await res.json()) as {
        authenticated?: unknown;
        tenant_id?: unknown;
        role?: unknown;
        auth_method?: unknown;
      };

      if (data.authenticated !== true) {
        setErrorMessage('SAML assertion was not authenticated.');
        return;
      }

      const role = typeof data.role === 'string' && data.role ? data.role : 'operator';
      const methodLabel =
        typeof data.auth_method === 'string' && data.auth_method ? data.auth_method : 'saml';

      dispatch(
        setAuthSession({
          token: currentToken || DEFAULT_DEV_TOKEN,
          authMethod: 'saml',
          userLabel: `${role} (${methodLabel})`,
        }),
      );
      if (typeof data.tenant_id === 'string' && data.tenant_id.trim()) {
        dispatch(setActiveTenantId(data.tenant_id));
      }
      navigate('/metrics');
    } catch {
      setErrorMessage('Unable to reach SAML exchange endpoint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-testid="login-page" {...stylex.props(styles.page)}>
      <section aria-label="Hummingbird platform highlights" {...stylex.props(styles.hero)}>
        <div className="hb-login-aurora" aria-hidden="true">
          <div className="hb-login-aurora-1" />
          <div className="hb-login-aurora-2" />
        </div>

        <div
          {...stylex.props(styles.heroBrand)}
          className={`hb-stagger-1 ${stylex.props(styles.heroBrand).className ?? ''}`}
        >
          <span className="hb-logo-float">
            <HummingbirdLogo size={36} />
          </span>
          <span {...stylex.props(styles.heroWordmark)}>hummingbird</span>
        </div>

        <div
          {...stylex.props(styles.heroCopy)}
          className={`hb-stagger-2 ${stylex.props(styles.heroCopy).className ?? ''}`}
        >
          <h1 {...stylex.props(styles.heroTitle)}>
            Clarity across your entire{' '}
            <span {...stylex.props(styles.heroHighlight)}>infrastructure.</span>
          </h1>
          <p {...stylex.props(styles.heroSubtitle)}>
            Unified observability. Verifiable intelligence. Built for enterprise environments.
          </p>

          <div {...stylex.props(styles.statGrid)}>
            <div {...stylex.props(styles.statCard)}>
              <span {...stylex.props(styles.statIcon)}>
                <Icon name="hosts" size={18} />
              </span>
              <div>
                <div {...stylex.props(styles.statValue)}>10,000+</div>
                <div {...stylex.props(styles.statLabel)}>Hosts</div>
              </div>
            </div>

            <div {...stylex.props(styles.statCard)}>
              <span {...stylex.props(styles.statIcon)}>
                <Icon name="metrics" size={18} />
              </span>
              <div>
                <div {...stylex.props(styles.statValue)}>500k</div>
                <div {...stylex.props(styles.statLabel)}>Metrics/sec</div>
              </div>
            </div>

            <div {...stylex.props(styles.statCard, styles.statCardLast)}>
              <span {...stylex.props(styles.statIcon)}>
                <Icon name="shield" size={18} />
              </span>
              <div>
                <div {...stylex.props(styles.statValue)}>100%</div>
                <div {...stylex.props(styles.statLabel)}>Air-gapped ready</div>
              </div>
            </div>
          </div>
        </div>

        <div
          {...stylex.props(styles.diagramBox)}
          className={`hb-stagger-3 ${stylex.props(styles.diagramBox).className ?? ''}`}
        >
          <svg
            viewBox="0 0 480 176"
            width="100%"
            height="176"
            role="img"
            aria-label="Hummingbird local telemetry topology diagram"
          >
            <g stroke="#2A3442" strokeWidth="1.2">
              <line x1="240" y1="30" x2="96" y2="88" />
              <line x1="240" y1="30" x2="384" y2="88" />
              <line x1="96" y1="88" x2="240" y2="146" />
              <line x1="384" y1="88" x2="240" y2="146" />
            </g>
            <g className="hb-svg-pulse" stroke="#14B8A6" strokeOpacity="0.65" strokeWidth="1.4">
              <line x1="240" y1="44" x2="240" y2="132" />
              <line x1="142" y1="88" x2="338" y2="88" />
            </g>
            <circle cx="240" cy="88" r="26" fill="#0A0A0A" stroke="#14B8A6" strokeWidth="1.6" />
            <path d="M228 80l12 8-4 4-8-12z" fill="#2DD4BF" />
            <path d="M236 92l8-6 8-3-4 9-12 8z" fill="#14B8A6" />

            <rect x="182" y="14" width="116" height="28" rx="14" fill="#111111" stroke="#303846" />
            <text x="234" y="32" fill="#F3F5F7" fontSize="11" textAnchor="middle" fontFamily="monospace">
              api-gateway
            </text>
            <circle cx="284" cy="28" r="3.5" fill="#10B981" />

            <rect x="34" y="74" width="108" height="28" rx="14" fill="#111111" stroke="#303846" />
            <text x="82" y="92" fill="#F3F5F7" fontSize="11" textAnchor="middle" fontFamily="monospace">
              database
            </text>
            <circle cx="128" cy="88" r="3.5" fill="#10B981" />

            <rect x="338" y="74" width="108" height="28" rx="14" fill="#111111" stroke="#303846" />
            <text x="386" y="92" fill="#F3F5F7" fontSize="11" textAnchor="middle" fontFamily="monospace">
              storage
            </text>
            <circle cx="432" cy="88" r="3.5" fill="#10B981" />

            <rect x="186" y="132" width="108" height="28" rx="14" fill="#111111" stroke="#303846" />
            <text x="234" y="150" fill="#F3F5F7" fontSize="11" textAnchor="middle" fontFamily="monospace">
              collector
            </text>
            <circle cx="280" cy="146" r="3.5" fill="#10B981" />
          </svg>
        </div>

        <div {...stylex.props(styles.trustBar)}>
          <StatusPill tone="ok" label="All systems operational" pulse />
          <span {...stylex.props(styles.trustDivider)}>|</span>
          <span>LOCAL TELEMETRY</span>
          <span {...stylex.props(styles.trustDivider)}>|</span>
          <span>PII MASKING ENABLED</span>
          <span {...stylex.props(styles.trustDivider)}>|</span>
          <span>PRIVATE AI ENGINE</span>
        </div>
      </section>

      <section aria-label="Workspace sign in" {...stylex.props(styles.authColumn)}>
        <div {...stylex.props(styles.authTopRow)}>
          <button
            type="button"
            aria-label={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} theme`}
            onClick={() => dispatch(setThemeMode(resolved === 'dark' ? 'light' : 'dark'))}
            {...stylex.props(styles.themeToggleBtn)}
          >
            <Icon name={resolved === 'dark' ? 'sun' : 'moon'} size={16} />
          </button>
          <span>Enterprise access</span>
        </div>

        <div
          {...stylex.props(styles.authBox)}
          className={`hb-stagger-4 ${stylex.props(styles.authBox).className ?? ''}`}
        >
          <div>
            <h2 {...stylex.props(styles.authTitle)}>Welcome back</h2>
            <p {...stylex.props(styles.authSubtitle)}>
              Sign in to your Hummingbird workspace.
            </p>
          </div>

          <div role="tablist" aria-label="Sign in method" {...stylex.props(styles.segmentedTabs)}>
            {(
              [
                { id: 'oidc', label: 'OIDC SSO', icon: 'shield' },
                { id: 'saml', label: 'SAML 2.0', icon: 'user' },
                { id: 'ldap', label: 'LDAP', icon: 'hosts' },
                { id: 'token', label: 'API token', icon: 'key' },
              ] as const
            ).map((item) => {
              const selected = tab === item.id;
              return (
                <button
                  key={item.id}
                  id={`${baseId}-login-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setTab(item.id);
                    setErrorMessage(null);
                  }}
                  {...stylex.props(styles.segmentedTab, selected && styles.segmentedTabActive)}
                >
                  <Icon name={item.icon} size={14} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {errorMessage ? (
            <div role="alert" {...stylex.props(styles.errorText)}>
              {errorMessage}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
            {tab === 'oidc' ? (
              <div {...stylex.props(styles.fieldWrap)}>
                <label htmlFor={`${baseId}-email`} {...stylex.props(styles.fieldLabel)}>
                  Work email
                </label>
                <Input
                  id={`${baseId}-email`}
                  type="email"
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  placeholder="name@company.com"
                />
              </div>
            ) : null}

            {tab === 'saml' ? (
              <div {...stylex.props(styles.fieldWrap)}>
                <label htmlFor={`${baseId}-saml`} {...stylex.props(styles.fieldLabel)}>
                  SAML 2.0 assertion (Base64)
                </label>
                <Input
                  id={`${baseId}-saml`}
                  type="text"
                  value={samlPayload}
                  onChange={(e) => setSamlPayload(e.target.value)}
                  placeholder="PHNhbWxwOlJlc3BvbnNlIC4uLg=="
                />
              </div>
            ) : null}

            {tab === 'ldap' ? (
              <>
                <div {...stylex.props(styles.fieldWrap)}>
                  <div {...stylex.props(styles.ldapHeaderRow)}>
                    <label htmlFor={`${baseId}-ldap-server`} {...stylex.props(styles.fieldLabel)}>
                      LDAP Server
                    </label>
                    <button
                      type="button"
                      onClick={() => setLdapSetupOpen((prev) => !prev)}
                      {...stylex.props(styles.linkAction)}
                    >
                      {ldapSetupOpen ? 'Hide LDAP setup' : 'Setup LDAP server'}
                    </button>
                  </div>
                  {ldapServers.length > 0 ? (
                    <Select
                      id={`${baseId}-ldap-server`}
                      aria-label="LDAP Server"
                      value={activeLdapServer?.id ?? ''}
                      onChange={(e) => setSelectedLdapId(e.target.value)}
                    >
                      {ldapServers.map((srv) => (
                        <option key={srv.id} value={srv.id}>
                          {srv.name} ({srv.useTls ? 'ldaps' : 'ldap'}://{srv.host}:{srv.port})
                        </option>
                      ))}
                    </Select>
                  ) : null}
                </div>

                {ldapSetupOpen ? (
                  <div data-testid="ldap-setup-panel" {...stylex.props(styles.ldapSetupCard)}>
                    <div {...stylex.props(styles.ldapSetupGrid)}>
                      <label {...stylex.props(styles.fieldWrap)}>
                        <span {...stylex.props(styles.fieldLabel)}>Server Name</span>
                        <Input
                          aria-label="LDAP Server Name"
                          value={ldapName}
                          onChange={(e) => setLdapName(e.target.value)}
                          placeholder="Corp Active Directory"
                        />
                      </label>
                      <label {...stylex.props(styles.fieldWrap)}>
                        <span {...stylex.props(styles.fieldLabel)}>Host</span>
                        <Input
                          aria-label="LDAP Host"
                          value={ldapHost}
                          onChange={(e) => setLdapHost(e.target.value)}
                          placeholder="ldap.corp.local"
                        />
                      </label>
                      <label {...stylex.props(styles.fieldWrap)}>
                        <span {...stylex.props(styles.fieldLabel)}>Port</span>
                        <Input
                          aria-label="LDAP Port"
                          value={ldapPort}
                          onChange={(e) => setLdapPort(e.target.value)}
                          placeholder="636"
                        />
                      </label>
                      <label {...stylex.props(styles.fieldWrap)}>
                        <span {...stylex.props(styles.fieldLabel)}>Base DN</span>
                        <Input
                          aria-label="LDAP Base DN"
                          value={ldapBaseDn}
                          onChange={(e) => setLdapBaseDn(e.target.value)}
                          placeholder="dc=corp,dc=local"
                        />
                      </label>
                      <label {...stylex.props(styles.fieldWrap)}>
                        <span {...stylex.props(styles.fieldLabel)}>Bind DN</span>
                        <Input
                          aria-label="LDAP Bind DN"
                          value={ldapBindDn}
                          onChange={(e) => setLdapBindDn(e.target.value)}
                          placeholder="cn=readonly,dc=corp,dc=local"
                        />
                      </label>
                      <label {...stylex.props(styles.fieldWrap)}>
                        <span {...stylex.props(styles.fieldLabel)}>User Filter</span>
                        <Input
                          aria-label="LDAP User Filter"
                          value={ldapUserFilter}
                          onChange={(e) => setLdapUserFilter(e.target.value)}
                          placeholder="(uid={{username}})"
                        />
                      </label>
                    </div>
                    <div {...stylex.props(styles.ldapHeaderRow)}>
                      <label {...stylex.props(styles.ldapCheckboxRow)}>
                        <input
                          type="checkbox"
                          checked={ldapUseTls}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setLdapUseTls(checked);
                            if (checked && ldapPort === '389') setLdapPort('636');
                            if (!checked && ldapPort === '636') setLdapPort('389');
                          }}
                        />
                        <span>Use LDAPS (TLS)</span>
                      </label>
                      <Button type="button" variant="secondary" onClick={handleSaveLdapServer}>
                        Save LDAP Server
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div {...stylex.props(styles.fieldWrap)}>
                  <label htmlFor={`${baseId}-ldap-user`} {...stylex.props(styles.fieldLabel)}>
                    LDAP Username
                  </label>
                  <Input
                    id={`${baseId}-ldap-user`}
                    aria-label="LDAP Username"
                    value={ldapUsername}
                    onChange={(e) => setLdapUsername(e.target.value)}
                    placeholder="jdoe"
                  />
                </div>
                <div {...stylex.props(styles.fieldWrap)}>
                  <label htmlFor={`${baseId}-ldap-pass`} {...stylex.props(styles.fieldLabel)}>
                    LDAP Password
                  </label>
                  <Input
                    id={`${baseId}-ldap-pass`}
                    aria-label="LDAP Password"
                    type="password"
                    autoComplete="off"
                    value={ldapPassword}
                    onChange={(e) => setLdapPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
              </>
            ) : null}

            {tab === 'token' ? (
              <div {...stylex.props(styles.fieldWrap)}>
                <label htmlFor={`${baseId}-token`} {...stylex.props(styles.fieldLabel)}>
                  API Bearer Token
                </label>
                <Input
                  id={`${baseId}-token`}
                  aria-label="Bearer Token"
                  type="password"
                  autoComplete="off"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="hb_..."
                />
              </div>
            ) : null}

            <button type="submit" disabled={submitting} {...stylex.props(styles.primaryCta)}>
              <span>
                {submitting
                  ? 'Authenticating...'
                  : tab === 'oidc'
                    ? 'Continue with SSO'
                    : tab === 'saml'
                      ? 'Continue with SAML 2.0'
                      : tab === 'ldap'
                        ? 'Sign in with LDAP'
                        : 'Sign in with API token'}
              </span>
            </button>
          </form>

          <div {...stylex.props(styles.orRow)}>
            <span {...stylex.props(styles.orLine)} />
            <span>OR</span>
            <span {...stylex.props(styles.orLine)} />
          </div>

          <button
            type="button"
            onClick={() => {
              setTab('token');
              setErrorMessage(null);
            }}
            {...stylex.props(styles.secondaryBtn)}
          >
            <Icon name="key" size={14} />
            <span>Use API bearer token</span>
          </button>

          <div {...stylex.props(styles.rememberRow)}>
            <label {...stylex.props(styles.checkboxLabel)}>
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
              />
              <span>Remember this device</span>
            </label>
            <button
              type="button"
              onClick={() => dispatch(setSignInModalOpen(true))}
              {...stylex.props(styles.linkAction)}
            >
              Need help signing in?
            </button>
          </div>
        </div>

        <div {...stylex.props(styles.authFooter)}>
          <span>Privacy</span>
          <span>Security</span>
          <span>Your data stays within your environment</span>
        </div>
      </section>
    </div>
  );
}
