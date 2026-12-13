import React, { useEffect, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Badge, Button, Card, EmptyState } from '../primitives/Controls';
import { formatRelativeTime } from '../primitives/FreshnessBadge';
import { SkeletonBlock } from '../primitives/Skeleton';

export type ActivityResourceType =
  | 'host'
  | 'alert_rule'
  | 'incident'
  | 'dashboard'
  | 'service';

export interface ActivityFeedItem {
  id: string;
  resource_type: ActivityResourceType | string;
  resource_id: string;
  actor: string;
  action: string;
  summary: string;
  created_at: string;
  metadata?: Record<string, unknown>;
}

export interface ActivityFeedPanelProps {
  resourceType: ActivityResourceType;
  resourceId: string;
  token?: string | null;
  demoEntries?: ActivityFeedItem[];
  onLoadError?: (error: Error) => void;
  title?: string;
}

const styles = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
  },
  title: {
    margin: 0,
    fontSize: '0.95rem',
    fontWeight: 600,
    color: 'var(--hb-text-primary, #f1f5f9)',
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.625rem',
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  item: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.35rem',
    padding: '0.625rem 0.75rem',
    borderRadius: '0.5rem',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'var(--hb-border-subtle, rgba(148, 163, 184, 0.2))',
    backgroundColor: 'var(--hb-surface-subtle, rgba(15, 23, 42, 0.35))',
  },
  itemTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
    flexWrap: 'wrap',
  },
  actorRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    flexWrap: 'wrap',
  },
  actor: {
    fontSize: '0.85rem',
    fontWeight: 600,
    color: 'var(--hb-text-primary, #f1f5f9)',
  },
  summary: {
    margin: 0,
    fontSize: '0.85rem',
    color: 'var(--hb-text-secondary, #cbd5e1)',
  },
  diffPre: {
    margin: 0,
    padding: '0.5rem',
    borderRadius: '0.375rem',
    backgroundColor: 'var(--hb-surface-code, rgba(2, 6, 23, 0.65))',
    color: 'var(--hb-text-secondary, #cbd5e1)',
    fontSize: '0.75rem',
    overflowX: 'auto',
  },
});

function actionTone(action: string): 'neutral' | 'ok' | 'warn' | 'crit' {
  const lower = action.toLowerCase();
  if (lower.includes('delete') || lower.includes('remove')) return 'crit';
  if (lower.includes('create') || lower.includes('resolve')) return 'ok';
  if (lower.includes('update') || lower.includes('ack')) return 'warn';
  return 'neutral';
}

export const ActivityFeedPanel: React.FC<ActivityFeedPanelProps> = ({
  resourceType,
  resourceId,
  token,
  demoEntries,
  onLoadError,
  title = 'Activity History',
}) => {
  const [entries, setEntries] = useState<ActivityFeedItem[]>(demoEntries ?? []);
  const [loading, setLoading] = useState<boolean>(!demoEntries);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (demoEntries) {
      setEntries(demoEntries);
      setLoading(false);
      return;
    }
    if (!resourceId) {
      setEntries([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    fetch(
      `/api/v1/activity?resource_type=${encodeURIComponent(resourceType)}&resource_id=${encodeURIComponent(resourceId)}`,
      { headers },
    )
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Failed to load activity (${res.status})`);
        }
        return (await res.json()) as { items?: ActivityFeedItem[] } | ActivityFeedItem[];
      })
      .then((payload) => {
        if (cancelled) return;
        const items = Array.isArray(payload) ? payload : (payload.items ?? []);
        setEntries(items);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setEntries([]);
        if (onLoadError) {
          onLoadError(err instanceof Error ? err : new Error(String(err)));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [resourceType, resourceId, token, demoEntries, onLoadError]);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <Card>
      <div {...stylex.props(styles.root)} data-testid="activity-feed-panel">
        <div {...stylex.props(styles.header)}>
          <h3 {...stylex.props(styles.title)}>{title}</h3>
          <Badge tone="neutral">{entries.length} events</Badge>
        </div>

        {loading ? (
          <div aria-label="Loading activity">
            <SkeletonBlock height="h36" />
          </div>
        ) : entries.length === 0 ? (
          <EmptyState
            title="No activity recorded"
            description="Changes to this resource will appear here."
          />
        ) : (
          <ul {...stylex.props(styles.list)}>
            {entries.map((entry) => {
              const hasMetadata =
                entry.metadata != null && Object.keys(entry.metadata).length > 0;
              const isExpanded = Boolean(expandedIds[entry.id]);
              return (
                <li key={entry.id} {...stylex.props(styles.item)}>
                  <div {...stylex.props(styles.itemTop)}>
                    <div {...stylex.props(styles.actorRow)}>
                      <span {...stylex.props(styles.actor)}>{entry.actor}</span>
                      <Badge tone={actionTone(entry.action)}>{entry.action}</Badge>
                    </div>
                    <span>{formatRelativeTime(entry.created_at)}</span>
                  </div>
                  <p {...stylex.props(styles.summary)}>{entry.summary}</p>
                  {hasMetadata ? (
                    <div>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => toggleExpanded(entry.id)}
                      >
                        {isExpanded ? 'Hide diff' : 'Show diff'}
                      </Button>
                      {isExpanded ? (
                        <pre {...stylex.props(styles.diffPre)}>
                          {JSON.stringify(entry.metadata, null, 2)}
                        </pre>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
};
