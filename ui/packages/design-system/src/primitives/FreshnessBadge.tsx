import { StatusPill } from './StatusPill';

export interface FreshnessBadgeProps {
  updatedAt: number | string | null;
  streamConnected?: boolean;
  hasError?: boolean;
  staleAfterMs?: number;
}

function toTimestampMs(updatedAt: number | string | null): number | null {
  if (updatedAt === null || updatedAt === undefined) {
    return null;
  }
  if (typeof updatedAt === 'number') {
    return Number.isFinite(updatedAt) ? updatedAt : null;
  }
  const parsed = Date.parse(updatedAt);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatRelativeTime(
  updatedAt: number | string | null,
  now: number = Date.now(),
): string {
  const ts = toTimestampMs(updatedAt);
  if (ts === null) {
    return 'Never updated';
  }
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 60) {
    return `Updated ${diffSec}s ago`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `Updated ${diffMin}m ago`;
  }
  const diffHours = Math.floor(diffMin / 60);
  return `Updated ${diffHours}h ago`;
}

export function FreshnessBadge({
  updatedAt,
  streamConnected = false,
  hasError = false,
  staleAfterMs = 30_000,
}: FreshnessBadgeProps) {
  const ts = toTimestampMs(updatedAt);
  const isoTitle = ts !== null ? new Date(ts).toISOString() : 'Never updated';

  if (hasError) {
    return (
      <span title={isoTitle}>
        <StatusPill tone="crit" label="Unavailable" />
      </span>
    );
  }

  if (streamConnected) {
    return (
      <span title={isoTitle}>
        <StatusPill tone="ok" label="Live" pulse />
      </span>
    );
  }

  const now = Date.now();
  const ageMs = ts !== null ? Math.max(0, now - ts) : Number.POSITIVE_INFINITY;
  const isStale = ts === null || ageMs > staleAfterMs;
  const label = formatRelativeTime(ts, now);

  return (
    <span title={isoTitle}>
      <StatusPill tone={isStale ? 'warn' : 'neutral'} label={label} />
    </span>
  );
}
