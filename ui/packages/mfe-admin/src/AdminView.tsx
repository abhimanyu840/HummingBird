import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import { tokens } from '@hummingbird/design-system/tokens.stylex';
import {
  Button,
  Card,
  CardListSkeleton,
  DataTable,
  EmptyState,
  ErrorPanel,
  FreshnessBadge,
  Input,
  PageHeader,
  paginateArray,
  Select,
  StatusPill,
  TechnicalDetails,
  type ColumnDef,
} from '@hummingbird/design-system';
import {
  addLdapServer,
  openHelpDrawer,
  removeLdapServer,
  serializeApiError,
  toggleLdapServer,
  useAppDispatch,
  useAppSelector,
  useI18n,
} from '@hummingbird/shell';
import {
  createInvite,
  createSsoProvider,
  fetchAuditLogs,
  fetchInvites,
  fetchResolutionCandidates,
  fetchSsoProviders,
  mergeEntities,
  splitEntityLink,
  type AuditLogEntry,
  type CreateInviteResponse,
  type EntityMergeLink,
  type InviteRole,
  type ResolutionCandidate,
  type SsoProviderConfig,
  type UserInvite,
} from './adminApi';
import {
  addSsoProvider,
  resetAdminData,
  setActiveTab,
  setAdminError,
  setAdminLoading,
  setAuditLogs,
  setResolutionData,
  setSsoProviders,
  type AdminTab,
} from './adminSlice';
import { adminStyles } from './admin.stylex';

const TABS: ReadonlyArray<{ id: AdminTab; labelKey?: string; label: string }> = [
  { id: 'resolution', labelKey: 'common.possibleDuplicateServers', label: 'Possible duplicate servers' },
  { id: 'audit', labelKey: 'nav.auditLog', label: 'Audit Log' },
  { id: 'sso', label: 'Sign-in & Access' },
];

const DEMO_CANDIDATES: ResolutionCandidate[] = [
  {
    id: 'demo-cand-1',
    source_entity_id: 'ent-dt-core-01',
    target_entity_id: 'ent-ag-core-01',
    source_name: 'prod-core-00001 (dynatrace)',
    target_name: 'prod-core-00001 (agent)',
    confidence: 0.78,
    match_signals: ['hostname', 'ip_v4'],
    status: 'pending',
    created_at: '2026-12-06T00:02:00Z',
  },
];

const DEMO_MERGE_LINKS: EntityMergeLink[] = [
  {
    id: 'demo-link-1',
    canonical_entity_id: 'ent-sn-pay-01',
    merged_entity_id: 'ent-me-pay-01',
    source_system: 'servicenow',
    confidence: 0.96,
    match_signals: ['fqdn', 'serial_number'],
    status: 'active',
    resolved_by: 'auto',
    created_at: '2026-12-05T23:40:00Z',
  },
];

const DEMO_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'demo-aud-1',
    actor_id: 'sre-lead@corp.local',
    action: 'resolution.merge',
    resource_type: 'entity_merge_link',
    resource_id: 'demo-link-1',
    created_at: '2026-12-05T23:40:00Z',
  },
  {
    id: 'demo-aud-2',
    actor_id: 'sec-admin@corp.local',
    action: 'sso.create',
    resource_type: 'sso_provider',
    resource_id: 'demo-sso-1',
    created_at: '2026-12-05T22:15:00Z',
  },
];

const DEMO_SSO_PROVIDERS: SsoProviderConfig[] = [
  {
    id: 'demo-sso-1',
    protocol: 'oidc',
    name: 'Airgap Keycloak IdP',
    issuer: 'https://sso.airgap.local/realms/hummingbird',
    audience: 'hummingbird-console',
    enabled: true,
  },
];

const localStyles = stylex.create({
  sectionHeaderRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceSm,
  },
  warnBanner: {
    marginTop: tokens.spaceSm,
    paddingTop: tokens.spaceMd,
    paddingRight: tokens.spaceMd,
    paddingBottom: tokens.spaceMd,
    paddingLeft: tokens.spaceMd,
    borderRadius: tokens.radiusMd,
    backgroundColor: tokens.statusWarnSoft,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.statusWarn,
    color: tokens.textPrimary,
    fontSize: '13px',
  },
  inviteLinkBox: {
    marginTop: tokens.spaceMd,
    paddingTop: tokens.spaceMd,
    paddingRight: tokens.spaceMd,
    paddingBottom: tokens.spaceMd,
    paddingLeft: tokens.spaceMd,
    borderRadius: tokens.radiusMd,
    backgroundColor: tokens.bgSurfaceElevated,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderSubtle,
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceSm,
  },
  inviteUrlCode: {
    fontFamily: tokens.fontMono,
    fontSize: '12px',
    color: tokens.accentPrimary,
    wordBreak: 'break-all',
  },
});

export function AdminView() {
  const { t } = useI18n();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const adminState = useAppSelector((s) => s.admin);
  const activeTab = adminState?.activeTab ?? 'resolution';
  const ldapServers = useAppSelector((s) => s.uiShell.ldapServers);
  const candidates = adminState?.candidates ?? [];
  const mergeLinks = adminState?.mergeLinks ?? [];
  const auditLogs = adminState?.auditLogs ?? [];
  const ssoProviders = adminState?.ssoProviders ?? [];
  const loading = adminState?.loading ?? true;
  const error = adminState?.error ?? null;
  const lastFetchedAt = adminState?.lastFetchedAt ?? null;

  const [protocol, setProtocol] = useState<'oidc' | 'saml'>('oidc');
  const [providerName, setProviderName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [audience, setAudience] = useState('');
  const [jwksUrl, setJwksUrl] = useState('');
  const [emailDomains, setEmailDomains] = useState('');
  const [submittingSso, setSubmittingSso] = useState(false);

  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<InviteRole>('viewer');
  const [submittingInvite, setSubmittingInvite] = useState(false);
  const [latestInvite, setLatestInvite] = useState<CreateInviteResponse | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [ldapName, setLdapName] = useState('Corp Active Directory');
  const [ldapHost, setLdapHost] = useState('ldap.corp.local');
  const [ldapPort, setLdapPort] = useState('636');
  const [ldapBaseDn, setLdapBaseDn] = useState('dc=corp,dc=local');
  const [ldapBindDn, setLdapBindDn] = useState('cn=readonly,dc=corp,dc=local');
  const [ldapUserFilter, setLdapUserFilter] = useState('(uid={{username}})');
  const [ldapUseTls, setLdapUseTls] = useState(true);

  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  const loadTabData = useCallback(
    async (tab: AdminTab, signal?: AbortSignal) => {
      if (dataMode === 'demo') {
        epochRef.current += 1;
        if (tab === 'resolution') {
          dispatch(
            setResolutionData({
              candidates: DEMO_CANDIDATES,
              mergeLinks: DEMO_MERGE_LINKS,
            }),
          );
        } else if (tab === 'audit') {
          dispatch(setAuditLogs(DEMO_AUDIT_LOGS));
        } else {
          dispatch(setSsoProviders(DEMO_SSO_PROVIDERS));
        }
        return;
      }

      epochRef.current += 1;
      const currentEpoch = epochRef.current;
      dispatch(setAdminLoading(true));
      try {
        if (tab === 'resolution') {
          const data = await fetchResolutionCandidates(token, signal);
          if (!signal?.aborted && currentEpoch === epochRef.current) {
            dispatch(
              setResolutionData({
                candidates: data.candidates,
                mergeLinks: data.merge_links,
              }),
            );
          }
        } else if (tab === 'audit') {
          const logs = await fetchAuditLogs(token, signal);
          if (!signal?.aborted && currentEpoch === epochRef.current) {
            dispatch(setAuditLogs(logs));
          }
        } else {
          const [providers, inviteList] = await Promise.all([
            fetchSsoProviders(token, signal),
            fetchInvites(token, signal).catch(() => [] as UserInvite[]),
          ]);
          if (!signal?.aborted && currentEpoch === epochRef.current) {
            dispatch(setSsoProviders(providers));
            setInvites(inviteList);
          }
        }
      } catch (err) {
        if (!signal?.aborted && currentEpoch === epochRef.current) {
          dispatch(setAdminError(serializeApiError(err)));
        }
      }
    },
    [dataMode, dispatch, token],
  );

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode !== 'demo' && prevMode === 'demo') {
      dispatch(resetAdminData());
    }

    const controller = new AbortController();
    void loadTabData(activeTab, controller.signal);
    return () => {
      controller.abort();
    };
  }, [activeTab, activeTenantId, dataMode, dispatch, loadTabData]);

  const handleMerge = async (candidate: ResolutionCandidate) => {
    if (dataMode === 'demo') {
      const remaining = candidates.filter((c) => c.id !== candidate.id);
      const nextLink: EntityMergeLink = {
        id: `demo-link-${Date.now()}`,
        canonical_entity_id: candidate.target_entity_id,
        merged_entity_id: candidate.source_entity_id,
        source_system: 'dynatrace',
        confidence: candidate.confidence,
        match_signals: candidate.match_signals,
        status: 'active',
        resolved_by: 'manual',
        created_at: new Date().toISOString(),
      };
      dispatch(setResolutionData({ candidates: remaining, mergeLinks: [nextLink, ...mergeLinks] }));
      return;
    }

    try {
      await mergeEntities(
        {
          source_entity_id: candidate.source_entity_id,
          target_entity_id: candidate.target_entity_id,
          candidate_id: candidate.id,
        },
        token,
      );
      await loadTabData('resolution');
    } catch (err) {
      dispatch(setAdminError(serializeApiError(err)));
    }
  };

  const handleSplit = async (linkId: string) => {
    if (dataMode === 'demo') {
      const nextLinks = mergeLinks.map((l) =>
        l.id === linkId ? { ...l, status: 'split' as const } : l,
      );
      dispatch(setResolutionData({ candidates, mergeLinks: nextLinks }));
      return;
    }

    try {
      await splitEntityLink(linkId, token);
      await loadTabData('resolution');
    } catch (err) {
      dispatch(setAdminError(serializeApiError(err)));
    }
  };

  const handleAddLdap = (e: FormEvent) => {
    e.preventDefault();
    const portNum = Number.parseInt(ldapPort, 10);
    if (!ldapName.trim() || !ldapHost.trim() || !ldapBaseDn.trim() || Number.isNaN(portNum)) {
      dispatch(setAdminError('Enter valid LDAP server name, host, port, and Base DN.'));
      return;
    }
    dispatch(setAdminError(null));
    dispatch(
      addLdapServer({
        name: ldapName.trim(),
        host: ldapHost.trim(),
        port: portNum,
        useTls: ldapUseTls,
        baseDn: ldapBaseDn.trim(),
        bindDn: ldapBindDn.trim(),
        userFilter: ldapUserFilter.trim() || '(uid={{username}})',
        enabled: true,
      }),
    );
  };

  const handleCreateSso = async (e: FormEvent) => {
    e.preventDefault();
    if (!providerName.trim() || !issuer.trim()) {
      return;
    }

    const parsedDomains = emailDomains
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);

    if (dataMode === 'demo') {
      dispatch(
        addSsoProvider({
          id: `demo-sso-${Date.now()}`,
          protocol,
          name: providerName.trim(),
          issuer: issuer.trim(),
          audience: audience.trim(),
          jwks_url: jwksUrl.trim() || undefined,
          email_domains: parsedDomains.length > 0 ? parsedDomains : undefined,
          enabled: true,
        }),
      );
      setProviderName('');
      setIssuer('');
      setAudience('');
      setJwksUrl('');
      setEmailDomains('');
      return;
    }

    setSubmittingSso(true);
    try {
      const created = await createSsoProvider(
        {
          protocol,
          name: providerName.trim(),
          issuer: issuer.trim(),
          audience: audience.trim(),
          jwks_url: jwksUrl.trim() || undefined,
          email_domains: parsedDomains.length > 0 ? parsedDomains : undefined,
        },
        token,
      );
      dispatch(addSsoProvider(created));
      setProviderName('');
      setIssuer('');
      setAudience('');
      setJwksUrl('');
      setEmailDomains('');
    } catch (err) {
      dispatch(setAdminError(serializeApiError(err)));
    } finally {
      setSubmittingSso(false);
    }
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    const normalizedEmail = inviteEmail.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      dispatch(setAdminError('Enter a valid teammate email address.'));
      return;
    }
    dispatch(setAdminError(null));
    setCopiedInvite(false);

    if (dataMode === 'demo') {
      const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
      const created: CreateInviteResponse = {
        id: `demo-inv-${Date.now()}`,
        email: normalizedEmail,
        role: inviteRole,
        expires_at: expiresAt,
        invite_url: `#/invite?token=demo-invite-${Date.now()}`,
      };
      setLatestInvite(created);
      setInvites((prev) => [
        {
          id: created.id,
          email: created.email,
          role: created.role,
          expires_at: created.expires_at,
          used_at: null,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setInviteEmail('');
      return;
    }

    setSubmittingInvite(true);
    try {
      const created = await createInvite(
        { email: normalizedEmail, role: inviteRole },
        token,
      );
      setLatestInvite(created);
      setInvites((prev) => [
        {
          id: created.id,
          email: created.email,
          role: created.role,
          expires_at: created.expires_at,
          used_at: null,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setInviteEmail('');
    } catch (err) {
      dispatch(setAdminError(serializeApiError(err)));
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!latestInvite) {
      return;
    }
    try {
      await navigator.clipboard?.writeText(latestInvite.invite_url);
      setCopiedInvite(true);
    } catch {
      setCopiedInvite(false);
    }
  };

  const pageHeaderMeta = (() => {
    const path = location.pathname;
    if (path.startsWith('/admin/privacy')) {
      return {
        title: t('pages.admin.dataPrivacy.title'),
        description: t('pages.admin.dataPrivacy.description'),
      };
    }
    if (path.startsWith('/admin/audit')) {
      return {
        title: t('pages.admin.auditLog.title'),
        description: t('pages.admin.auditLog.description'),
      };
    }
    if (path.startsWith('/admin/settings')) {
      return {
        title: t('pages.admin.settingsLicense.title'),
        description: t('pages.admin.settingsLicense.description'),
      };
    }
    return {
      title: t('pages.admin.usersAccess.title'),
      description: t('pages.admin.usersAccess.description'),
    };
  })();

  return (
    <div {...stylex.props(adminStyles.stack)}>
      <PageHeader
        title={pageHeaderMeta.title}
        description={pageHeaderMeta.description}
        secondaryControls={<FreshnessBadge updatedAt={lastFetchedAt} hasError={Boolean(error)} />}
        helpTo="/help/glossary"
        onInContextHelpClick={() => dispatch(openHelpDrawer('admin'))}
      />
      <Card>
        <div {...stylex.props(adminStyles.toolbar)}>
          <div role="tablist" aria-label="Admin sections" {...stylex.props(adminStyles.tabRow)}>
            {TABS.map((tab) => (
              <Button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                variant={activeTab === tab.id ? 'primary' : 'secondary'}
                onClick={() => dispatch(setActiveTab(tab.id))}
              >
                {tab.labelKey ? t(tab.labelKey) : tab.label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {error ? (
        <ErrorPanel
          error={error}
          onRetry={() => void loadTabData(activeTab)}
          context="Admin & Governance"
        />
      ) : null}

      {loading ? (
        <CardListSkeleton cards={3} label="Loading governance controls" />
      ) : activeTab === 'resolution' ? (
        <div role="tabpanel" aria-label="Possible duplicate servers" {...stylex.props(adminStyles.stack)}>
          <h3 {...stylex.props(adminStyles.sectionTitle)}>
            Possible duplicate servers — Same server? Confirm / Not the same
          </h3>
          {candidates.length === 0 ? (
            <Card>
              <EmptyState
                icon="admin"
                title="No possible duplicate servers to review."
                description="When multiple monitoring tools report the same server with partial confidence, reviewable merge candidates will appear here."
                secondaryAction={
                  <Button type="button" onClick={() => dispatch(openHelpDrawer('admin'))}>
                    {t('emptyStates.admin.secondaryAction')}
                  </Button>
                }
              />
            </Card>
          ) : (
            candidates.map((cand) => (
              <Card key={cand.id}>
                <div {...stylex.props(adminStyles.cardRow)}>
                  <div>
                    <h4 {...stylex.props(adminStyles.itemTitle)}>
                      {cand.source_name ?? cand.source_entity_id} ↔{' '}
                      {cand.target_name ?? cand.target_entity_id}
                    </h4>
                    <p {...stylex.props(adminStyles.itemMeta)}>
                      signals: {cand.match_signals.join(', ')} · {cand.created_at}
                    </p>
                  </div>
                  <div {...stylex.props(adminStyles.actions)}>
                    <StatusPill tone="warn" label={`confidence ${cand.confidence.toFixed(2)}`} />
                    <StatusPill tone="neutral" label={cand.status} />
                    {cand.status === 'pending' && (
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => void handleMerge(cand)}
                      >
                        Confirm same server
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))
          )}

          <h3 {...stylex.props(adminStyles.sectionTitle)}>Confirmed server matches</h3>
          {mergeLinks.length === 0 ? (
            <Card>
              <EmptyState
                icon="admin"
                title="No confirmed server matches."
                description="Confirmed entity merges link records from Dynatrace, ServiceNow, ManageEngine, and host agents into one canonical server."
                secondaryAction={
                  <Button type="button" onClick={() => dispatch(openHelpDrawer('admin'))}>
                    {t('emptyStates.admin.secondaryAction')}
                  </Button>
                }
              />
            </Card>
          ) : (
            mergeLinks.map((link) => (
              <Card key={link.id}>
                <div {...stylex.props(adminStyles.cardRow)}>
                  <div>
                    <h4 {...stylex.props(adminStyles.itemTitle)}>
                      canonical {link.canonical_entity_id} ← merged {link.merged_entity_id}
                    </h4>
                    <p {...stylex.props(adminStyles.itemMeta)}>
                      source: {link.source_system} · resolved by {link.resolved_by} ·{' '}
                      {link.created_at}
                    </p>
                  </div>
                  <div {...stylex.props(adminStyles.actions)}>
                    <StatusPill tone="ok" label={`confidence ${link.confidence.toFixed(2)}`} />
                    <StatusPill
                      tone={link.status === 'active' ? 'ok' : 'neutral'}
                      label={link.status}
                      pulse={link.status === 'active'}
                    />
                    {link.status === 'active' && (
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => void handleSplit(link.id)}
                      >
                        Split
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      ) : activeTab === 'audit' ? (
        <div role="tabpanel" aria-label="Audit Log" {...stylex.props(adminStyles.stack)}>
          {auditLogs.length === 0 ? (
            <Card>
              <EmptyState
                icon="shield"
                title="No immutable audit log entries recorded."
                description={t('emptyStates.admin.description')}
                secondaryAction={
                  <Button type="button" onClick={() => dispatch(openHelpDrawer('admin'))}>
                    {t('emptyStates.admin.secondaryAction')}
                  </Button>
                }
              />
            </Card>
          ) : (
            <DataTable<AuditLogEntry>
              label="Immutable Audit Logs"
              columns={
                [
                  {
                    accessorKey: 'actor_id',
                    header: 'Actor',
                    cell: ({ row }) => (
                      <span {...stylex.props(adminStyles.monoCell)}>{row.original.actor_id}</span>
                    ),
                  },
                  { accessorKey: 'action', header: 'Action' },
                  { accessorKey: 'resource_type', header: 'Resource Type' },
                  {
                    accessorKey: 'resource_id',
                    header: 'Resource ID',
                    cell: ({ row }) => (
                      <span {...stylex.props(adminStyles.monoCell)}>{row.original.resource_id}</span>
                    ),
                  },
                  {
                    accessorKey: 'created_at',
                    header: 'Timestamp',
                    cell: ({ row }) => (
                      <span {...stylex.props(adminStyles.monoCell)}>{row.original.created_at}</span>
                    ),
                  },
                ] satisfies ColumnDef<AuditLogEntry>[]
              }
              queryKey={['admin-audit-logs', dataMode, auditLogs.length]}
              fetchPage={(page) => Promise.resolve(paginateArray(auditLogs, page, 25))}
              height={420}
              initialSkeletonRows={8}
              getRowId={(entry) => entry.id}
              emptyMessage="No immutable audit log entries recorded."
            />
          )}
        </div>
      ) : (
        <div role="tabpanel" aria-label="SSO Providers" {...stylex.props(adminStyles.stack)}>
          <Card>
            <h3 {...stylex.props(adminStyles.sectionTitle)}>Invite teammate</h3>
            <form onSubmit={(e) => void handleCreateInvite(e)} {...stylex.props(adminStyles.formGrid)}>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Email</span>
                <Input
                  aria-label="Invite Email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@corp.local"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Role</span>
                <Select
                  aria-label="Invite Role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as InviteRole)}
                >
                  <option value="viewer">viewer</option>
                  <option value="operator">operator</option>
                  <option value="auditor">auditor</option>
                  <option value="admin">admin</option>
                </Select>
              </label>
              <div {...stylex.props(adminStyles.actions)}>
                <Button type="submit" variant="primary" disabled={submittingInvite}>
                  {submittingInvite ? 'Creating...' : 'Create invite'}
                </Button>
              </div>
            </form>
            {latestInvite ? (
              <div {...stylex.props(localStyles.inviteLinkBox)}>
                <div>
                  <div {...stylex.props(adminStyles.itemTitle)}>
                    One-time air-gapped invite link for {latestInvite.email} ({latestInvite.role})
                  </div>
                  <code {...stylex.props(localStyles.inviteUrlCode)}>{latestInvite.invite_url}</code>
                </div>
                <Button type="button" variant="secondary" onClick={() => void handleCopyInviteLink()}>
                  {copiedInvite ? 'Copied' : 'Copy invite link'}
                </Button>
              </div>
            ) : null}
          </Card>

          {invites.length === 0 ? (
            <Card>
              <p {...stylex.props(adminStyles.itemMeta)}>No team invites created yet.</p>
            </Card>
          ) : (
            invites.map((inv) => {
              const isUsed = Boolean(inv.used_at);
              const isExpired = !isUsed && Date.parse(inv.expires_at) <= Date.now();
              return (
                <Card key={inv.id}>
                  <div {...stylex.props(adminStyles.cardRow)}>
                    <div>
                      <h4 {...stylex.props(adminStyles.itemTitle)}>{inv.email}</h4>
                      <p {...stylex.props(adminStyles.itemMeta)}>expires: {inv.expires_at}</p>
                    </div>
                    <div {...stylex.props(adminStyles.actions)}>
                      <StatusPill tone="neutral" label={inv.role} />
                      <StatusPill
                        tone={isUsed ? 'ok' : isExpired ? 'warn' : 'neutral'}
                        label={isUsed ? 'used' : isExpired ? 'expired' : 'pending'}
                      />
                    </div>
                  </div>
                </Card>
              );
            })
          )}

          <Card>
            <h3 {...stylex.props(adminStyles.sectionTitle)}>Add OIDC / SAML Provider</h3>
            <form onSubmit={(e) => void handleCreateSso(e)} {...stylex.props(adminStyles.formGrid)}>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Protocol</span>
                <Select
                  aria-label="SSO Protocol"
                  value={protocol}
                  onChange={(e) => setProtocol(e.target.value as 'oidc' | 'saml')}
                >
                  <option value="oidc">OIDC</option>
                  <option value="saml">SAML 2.0</option>
                </Select>
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Provider Name</span>
                <Input
                  aria-label="Provider Name"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  placeholder="Corp Okta"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Issuer</span>
                <Input
                  aria-label="Issuer"
                  value={issuer}
                  onChange={(e) => setIssuer(e.target.value)}
                  placeholder="https://idp.corp.local"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Audience</span>
                <Input
                  aria-label="Audience"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  placeholder="hummingbird-api"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>JWKS URL (OIDC)</span>
                <Input
                  aria-label="JWKS URL"
                  value={jwksUrl}
                  onChange={(e) => setJwksUrl(e.target.value)}
                  placeholder="https://idp.corp.local/.well-known/jwks.json"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Email domains (comma-separated)</span>
                <Input
                  aria-label="Email domains (comma-separated)"
                  value={emailDomains}
                  onChange={(e) => setEmailDomains(e.target.value)}
                  placeholder="corp.local, example.com"
                />
              </label>
              <div {...stylex.props(adminStyles.actions)}>
                <Button type="submit" variant="primary" disabled={submittingSso}>
                  {submittingSso ? 'Saving...' : 'Add SSO Provider'}
                </Button>
              </div>
            </form>
          </Card>

          {ssoProviders.length === 0 ? (
            <Card>
              <EmptyState
                icon="shield"
                title="No OIDC or SAML SSO providers configured."
                description="Add an OIDC or SAML 2.0 identity provider above so team members can sign in with single sign-on."
                secondaryAction={
                  <Button type="button" onClick={() => dispatch(openHelpDrawer('admin'))}>
                    {t('emptyStates.admin.secondaryAction')}
                  </Button>
                }
              />
            </Card>
          ) : (
            ssoProviders.map((prov) => (
              <Card key={prov.id}>
                <div {...stylex.props(adminStyles.cardRow)}>
                  <div>
                    <h4 {...stylex.props(adminStyles.itemTitle)}>{prov.name}</h4>
                    <p {...stylex.props(adminStyles.itemMeta)}>
                      issuer: {prov.issuer} · audience: {prov.audience}
                      {prov.email_domains && prov.email_domains.length > 0
                        ? ` · domains: ${prov.email_domains.join(', ')}`
                        : ''}
                    </p>
                  </div>
                  <div {...stylex.props(adminStyles.actions)}>
                    <StatusPill tone="neutral" label={prov.protocol.toUpperCase()} />
                    <StatusPill
                      tone={prov.enabled ? 'ok' : 'warn'}
                      label={prov.enabled ? 'enabled' : 'disabled'}
                      pulse={prov.enabled}
                    />
                  </div>
                </div>
              </Card>
            ))
          )}

          <Card>
            <div {...stylex.props(localStyles.sectionHeaderRow)}>
              <h3 {...stylex.props(adminStyles.sectionTitle)}>
                Configure LDAP / Active Directory Server (UI)
              </h3>
              <StatusPill tone="warn" label="[HUMAN REVIEW]" />
            </div>
            <div role="note" aria-label="LDAP security review notice" {...stylex.props(localStyles.warnBanner)}>
              [HUMAN REVIEW] Directory bind requires backend LDAP enablement and security sign-off
              (LDAPS/StartTLS with certificate verification, parameterized filter escaping, and
              Vault secret_ref credentials).
            </div>
            <form onSubmit={handleAddLdap} {...stylex.props(adminStyles.formGrid)}>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Server Name</span>
                <Input
                  aria-label="Admin LDAP Server Name"
                  value={ldapName}
                  onChange={(e) => setLdapName(e.target.value)}
                  placeholder="Corp Active Directory"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Host</span>
                <Input
                  aria-label="Admin LDAP Host"
                  value={ldapHost}
                  onChange={(e) => setLdapHost(e.target.value)}
                  placeholder="ldap.corp.local"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Port</span>
                <Input
                  aria-label="Admin LDAP Port"
                  value={ldapPort}
                  onChange={(e) => setLdapPort(e.target.value)}
                  placeholder="636"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Base DN</span>
                <Input
                  aria-label="Admin LDAP Base DN"
                  value={ldapBaseDn}
                  onChange={(e) => setLdapBaseDn(e.target.value)}
                  placeholder="dc=corp,dc=local"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>Bind DN</span>
                <Input
                  aria-label="Admin LDAP Bind DN"
                  value={ldapBindDn}
                  onChange={(e) => setLdapBindDn(e.target.value)}
                  placeholder="cn=readonly,dc=corp,dc=local"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>User Filter</span>
                <Input
                  aria-label="Admin LDAP User Filter"
                  value={ldapUserFilter}
                  onChange={(e) => setLdapUserFilter(e.target.value)}
                  placeholder="(uid={{username}})"
                />
              </label>
              <label {...stylex.props(adminStyles.fieldLabel)}>
                <span>TLS</span>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setLdapUseTls((prev) => !prev)}
                >
                  {ldapUseTls ? 'LDAPS (TLS)' : 'Plain LDAP'}
                </Button>
              </label>
              <div {...stylex.props(adminStyles.actions)}>
                <Button type="submit" variant="primary">
                  Add LDAP Server
                </Button>
              </div>
            </form>
          </Card>

          {ldapServers.length === 0 ? (
            <Card>
              <EmptyState
                icon="shield"
                title="No LDAP servers configured yet."
                description="Connect an Active Directory or LDAP directory above to enable directory-backed authentication."
                secondaryAction={
                  <Button type="button" onClick={() => dispatch(openHelpDrawer('admin'))}>
                    {t('emptyStates.admin.secondaryAction')}
                  </Button>
                }
              />
            </Card>
          ) : (
            ldapServers.map((srv) => (
              <Card key={srv.id}>
                <div {...stylex.props(adminStyles.cardRow)}>
                  <div>
                    <h4 {...stylex.props(adminStyles.itemTitle)}>{srv.name}</h4>
                    <p {...stylex.props(adminStyles.itemMeta)}>
                      {srv.useTls ? 'ldaps' : 'ldap'}://{srv.host}:{srv.port} · baseDn: {srv.baseDn}
                    </p>
                  </div>
                  <div {...stylex.props(adminStyles.actions)}>
                    <StatusPill
                      tone={srv.enabled ? 'ok' : 'warn'}
                      label={srv.enabled ? 'enabled' : 'disabled'}
                      pulse={srv.enabled}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => dispatch(toggleLdapServer(srv.id))}
                    >
                      {srv.enabled ? 'Disable' : 'Enable'}
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() => dispatch(removeLdapServer(srv.id))}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}
      <TechnicalDetails
        summary={t('common.showTechnicalDetails')}
        hideSummary={t('common.hideTechnicalDetails')}
      >
        <div>
          Duplicate-server confidence thresholds: review queue 0.60–0.84, auto-match &ge; 0.85 ·
          Workspace ID: {activeTenantId}
        </div>
      </TechnicalDetails>
    </div>
  );
}
