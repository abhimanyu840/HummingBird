import * as stylex from '@stylexjs/stylex';
import { connectionsStyles } from '../connections.stylex';

export interface DataFlowSummaryProps {
  sourceName: string;
  intervalSeconds?: number;
  lastSuccessAt?: string | null;
  itemsSynced?: number;
}

function formatCadence(intervalSeconds?: number): string {
  const seconds =
    typeof intervalSeconds === 'number' && Number.isFinite(intervalSeconds) && intervalSeconds > 0
      ? Math.round(intervalSeconds)
      : 300;
  if (seconds < 60) {
    return `every ${seconds} sec`;
  }
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `every ${minutes} min`;
}

function formatLastSuccess(lastSuccessAt?: string | null): string {
  if (!lastSuccessAt) {
    return 'not yet synced';
  }
  const parsedMs = Date.parse(lastSuccessAt);
  if (!Number.isFinite(parsedMs)) {
    return 'not yet synced';
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - parsedMs) / 1000));
  if (diffSec < 60) {
    return `${diffSec} sec ago`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin} min ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return `${diffHr} hr ago`;
  }
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays} d ago`;
}

export function DataFlowSummary({
  sourceName,
  intervalSeconds,
  lastSuccessAt,
  itemsSynced,
}: DataFlowSummaryProps) {
  const cadenceLabel = formatCadence(intervalSeconds);
  const lastSuccessLabel = formatLastSuccess(lastSuccessAt);
  const count = itemsSynced ?? 0;

  return (
    <div {...stylex.props(connectionsStyles.dataFlowStrip)}>
      Data from {sourceName} arrives here {cadenceLabel}, last success {lastSuccessLabel}, {count}{' '}
      items
    </div>
  );
}
