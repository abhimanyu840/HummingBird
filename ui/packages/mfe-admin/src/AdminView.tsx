import { useCallback, useEffect, useState, type FormEvent } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  CardListSkeleton,
  EmptyState,
  Input,
  Select,
  TableRegion,
} from '@hummingbird/design-system';
import { useAppDispatch, useAppSelector } from '@hummingbird/shell';
import {
  createSsoProvider,
  fetchAuditLogs,
  fetchResolutionCandidates,
  fetchSsoProviders,
  mergeEntities,
  splitEntityLink,
  type ResolutionCandidate,
} from './adminApi';
import {
  addSsoProvider,
  setActiveTab,
  setAdminError,
  setAdminLoading,
  setAuditLogs,
  setResolutionData,
  setSsoProviders,
  type AdminTab,
} from './adminSlice';
import { adminStyles } from './admin.stylex';

const TABS: ReadonlyArray<{ id: AdminTab; label: string }> = [
  { id: 'resolution', label: 'Entity Resolution' },
  { id: 'audit', label: 'Audit Logs' },
  { id: 'sso', label: 'SSO Providers' },
];

export function AdminView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const adminState = useAppSelector((s) => s.admin);
  const activeTab = adminState?.activeTab ?? 'resolution';
  const candidates = adminState?.candidates ?? [];
  const mergeLinks = adminState?.mergeLinks ?? [];
  const auditLogs = adminState?.auditLogs ?? [];
  const ssoProviders = adminState?.ssoProviders ?? [];
  const loading = adminState?.loading ?? true;
  const error = adminState?.error ?? null;

  const [protocol, setProtocol] = useState<'oidc' | 'saml'>('oidc');
  const [providerName, setProviderName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [audience, setAudience] = useState('');
  const [jwksUrl, setJwksUrl] = useState('');
  const [submittingSso, setSubmittingSso] = useState(false);

  const loadTabData = useCallback(
    async (tab: AdminTab, signal?: AbortSignal) => {
      dispatch(setAdminLoading(true));
      try {
        if (tab === 'resolution') {
          const data = await fetchResolutionCandidates(token, signal);
          if (!signal?.aborted) {
            dispatch(
              setResolutionData({
                candidates: data.candidates,
                mergeLinks: data.merge_links,
              }),
            );
          }
        } else if (tab === 'audit') {
          const logs = await fetchAuditLogs(token, signal);
          if (!signal?.aborted) {
            dispatch(setAuditLogs(logs));
          }
        } else {
          const providers = await fetchSsoProviders(token, signal);
          if (!signal?.aborted) {
            dispatch(setSsoProviders(providers));
          }
        }
      } catch (err) {
        if (!signal?.aborted) {
          dispatch(setAdminError(err instanceof Error ? err.message : 'Failed to load admin data'));
        }
      }
    },
    [dispatch, token],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadTabData(activeTab, controller.signal);
    return () => {
      controller.abort();
    };
  }, [activeTab, loadTabData]);

  const handleMerge = async (candidate: ResolutionCandidate) => {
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
      dispatch(setAdminError(err instanceof Error ? err.message : 'Failed to merge entities'));
    }
  };

  const handleSplit = async (linkId: string) => {
    try {
      await splitEntityLink(linkId, token);
      await loadTabData('resolution');
    } catch (err) {
      dispatch(setAdminError(err instanceof Error ? err.message : 'Failed to split entity link'));
    }
  };

  const handleCreateSso = async (e: FormEvent) => {
    e.preventDefault();
    if (!providerName.trim() || !issuer.trim()) {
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
        },
        token,
      );
      dispatch(addSsoProvider(created));
      setProviderName('');
      setIssuer('');
      setAudience('');
      setJwksUrl('');
    } catch (err) {
      dispatch(setAdminError(err instanceof Error ? err.message : 'Failed to create SSO provider'));
    } finally {
      setSubmittingSso(false);
    }
  };

  return (
    <div {...stylex.props(adminStyles.stack)}>
      <Card>
        <div {...stylex.props(adminStyles.toolbar)}>
          <h2 {...stylex.props(adminStyles.title)}>Admin & Governance</h2>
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
                {tab.label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {error && (
        <div role="alert" {...stylex.props(adminStyles.errorBanner)}>
          {error}
        </div>
      )}

      {loading ? (
        <CardListSkeleton cards={3} label="Loading governance controls" />
      ) : activeTab === 'resolution' ? (
        <div role="tabpanel" aria-label="Entity Resolution" {...stylex.props(adminStyles.stack)}>
          <h3 {...stylex.props(adminStyles.sectionTitle)}>
            Review Queue (0.60–0.84 Confidence)
          </h3>
          {candidates.length === 0 ? (
            <Card>
              <EmptyState message="No pending entity resolution candidates." />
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
                    <Badge tone="warn">confidence {cand.confidence.toFixed(2)}</Badge>
                    <Badge tone="neutral">{cand.status}</Badge>
                    {cand.status === 'pending' && (
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => void handleMerge(cand)}
                      >
                        Merge
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))
          )}

          <h3 {...stylex.props(adminStyles.sectionTitle)}>Active Merge Links</h3>
          {mergeLinks.length === 0 ? (
            <Card>
              <EmptyState message="No active entity merge links." />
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
                    <Badge tone="ok">confidence {link.confidence.toFixed(2)}</Badge>
                    <Badge tone={link.status === 'active' ? 'ok' : 'neutral'}>
                      {link.status}
                    </Badge>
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
        <div role="tabpanel" aria-label="Audit Logs" {...stylex.props(adminStyles.stack)}>
          {auditLogs.length === 0 ? (
            <Card>
              <EmptyState message="No immutable audit log entries recorded." />
            </Card>
          ) : (
            <TableRegion label="Immutable Audit Logs">
              <thead>
                <tr>
                  <th {...stylex.props(adminStyles.th)}>Actor</th>
                  <th {...stylex.props(adminStyles.th)}>Action</th>
                  <th {...stylex.props(adminStyles.th)}>Resource Type</th>
                  <th {...stylex.props(adminStyles.th)}>Resource ID</th>
                  <th {...stylex.props(adminStyles.th)}>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((entry) => (
                  <tr key={entry.id}>
                    <td {...stylex.props(adminStyles.td, adminStyles.monoCell)}>
                      {entry.actor_id}
                    </td>
                    <td {...stylex.props(adminStyles.td)}>{entry.action}</td>
                    <td {...stylex.props(adminStyles.td)}>{entry.resource_type}</td>
                    <td {...stylex.props(adminStyles.td, adminStyles.monoCell)}>
                      {entry.resource_id}
                    </td>
                    <td {...stylex.props(adminStyles.td, adminStyles.monoCell)}>
                      {entry.created_at}
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableRegion>
          )}
        </div>
      ) : (
        <div role="tabpanel" aria-label="SSO Providers" {...stylex.props(adminStyles.stack)}>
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
              <div {...stylex.props(adminStyles.actions)}>
                <Button type="submit" variant="primary" disabled={submittingSso}>
                  {submittingSso ? 'Saving...' : 'Add SSO Provider'}
                </Button>
              </div>
            </form>
          </Card>

          {ssoProviders.length === 0 ? (
            <Card>
              <EmptyState message="No OIDC or SAML SSO providers configured." />
            </Card>
          ) : (
            ssoProviders.map((prov) => (
              <Card key={prov.id}>
                <div {...stylex.props(adminStyles.cardRow)}>
                  <div>
                    <h4 {...stylex.props(adminStyles.itemTitle)}>{prov.name}</h4>
                    <p {...stylex.props(adminStyles.itemMeta)}>
                      issuer: {prov.issuer} · audience: {prov.audience}
                    </p>
                  </div>
                  <div {...stylex.props(adminStyles.actions)}>
                    <Badge tone="neutral">{prov.protocol.toUpperCase()}</Badge>
                    <Badge tone={prov.enabled ? 'ok' : 'warn'}>
                      {prov.enabled ? 'enabled' : 'disabled'}
                    </Badge>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
