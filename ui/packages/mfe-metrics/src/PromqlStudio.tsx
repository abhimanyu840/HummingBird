import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Drawer,
  StatusPill,
} from '@hummingbird/design-system';
import type { ResultViewMode } from './metricsApi';
import { metricsStyles } from './metrics.stylex';

export interface PromqlStudioProps {
  open: boolean;
  onClose: () => void;
  expression: string;
  onExpressionChange: (expr: string) => void;
  labels: string[];
  seriesList: Record<string, string>[];
  resultView: ResultViewMode;
  onResultViewChange: (mode: ResultViewMode) => void;
  onRunQuery: (expr: string, mode: ResultViewMode) => void;
  running?: boolean;
  error?: string | null;
}

function formatSeriesChip(series: Record<string, string>): string {
  const metricName = series.__name__ ?? 'system.cpu.utilization';
  const hostId = series.host_id;
  return hostId ? `${metricName}{host_id="${hostId}"}` : metricName;
}

function insertLabelIntoExpression(expr: string, label: string): string {
  const trimmed = expr.trim();
  if (!trimmed) {
    return label === '__name__' ? 'system.cpu.utilization' : `{${label}=""}`;
  }
  if (label === '__name__') {
    return trimmed;
  }
  const closeBraceIdx = trimmed.lastIndexOf('}');
  if (closeBraceIdx !== -1) {
    const before = trimmed.slice(0, closeBraceIdx).trimEnd();
    const after = trimmed.slice(closeBraceIdx);
    const sep = before.endsWith('{') ? '' : ', ';
    return `${before}${sep}${label}=""${after}`;
  }
  return `${trimmed}{${label}=""}`;
}

export function PromqlStudio({
  open,
  onClose,
  expression,
  onExpressionChange,
  labels,
  seriesList,
  resultView,
  onResultViewChange,
  onRunQuery,
  running = false,
  error = null,
}: PromqlStudioProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="PromQL Studio"
      description="Execute raw PromQL against /api/v1/query_range & /api/v1/query with label and series discovery."
      side="right"
      footer={
        <div {...stylex.props(metricsStyles.studioActions)}>
          <StatusPill tone="info" label="PromQL HTTP v1" />
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div {...stylex.props(metricsStyles.studioBody)}>
        <label {...stylex.props(metricsStyles.label)}>
          <span>PromQL Expression</span>
          <textarea
            aria-label="PromQL Expression"
            value={expression}
            onChange={(e) => onExpressionChange(e.target.value)}
            placeholder='avg by (host_id)(system.cpu.utilization{host_id="prod-core-01"})'
            {...stylex.props(metricsStyles.studioTextarea)}
          />
        </label>

        <div {...stylex.props(metricsStyles.studioActions)}>
          <div role="group" aria-label="Studio result mode" {...stylex.props(metricsStyles.windowRow)}>
            <Button
              type="button"
              variant={resultView === 'range' ? 'primary' : 'secondary'}
              aria-pressed={resultView === 'range'}
              onClick={() => onResultViewChange('range')}
            >
              Range
            </Button>
            <Button
              type="button"
              variant={resultView === 'instant' ? 'primary' : 'secondary'}
              aria-pressed={resultView === 'instant'}
              onClick={() => onResultViewChange('instant')}
            >
              Instant
            </Button>
          </div>

          <Button
            type="button"
            variant="primary"
            disabled={running || expression.trim().length === 0}
            onClick={() => onRunQuery(expression, resultView)}
          >
            {running ? 'Running...' : 'Run Query'}
          </Button>
        </div>

        {error ? (
          <div role="alert" {...stylex.props(metricsStyles.errorBanner)}>
            {error}
          </div>
        ) : null}

        <div {...stylex.props(metricsStyles.studioSection)}>
          <h3 {...stylex.props(metricsStyles.sectionHeading)}>Discovered Labels (/api/v1/labels)</h3>
          <div {...stylex.props(metricsStyles.chipRow)}>
            {labels.length > 0 ? (
              labels.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => onExpressionChange(insertLabelIntoExpression(expression, label))}
                  {...stylex.props(metricsStyles.chipButton)}
                >
                  {label}
                </button>
              ))
            ) : (
              <span {...stylex.props(metricsStyles.mutedMono)}>No labels discovered yet</span>
            )}
          </div>
        </div>

        <div {...stylex.props(metricsStyles.studioSection)}>
          <h3 {...stylex.props(metricsStyles.sectionHeading)}>Active Series (/api/v1/series)</h3>
          <div {...stylex.props(metricsStyles.chipRow)}>
            {seriesList.length > 0 ? (
              seriesList.slice(0, 8).map((series, idx) => {
                const chipExpr = formatSeriesChip(series);
                return (
                  <button
                    key={`${chipExpr}-${idx}`}
                    type="button"
                    onClick={() => onExpressionChange(chipExpr)}
                    {...stylex.props(metricsStyles.chipButton)}
                  >
                    {chipExpr}
                  </button>
                );
              })
            ) : (
              <span {...stylex.props(metricsStyles.mutedMono)}>No series discovered yet</span>
            )}
          </div>
        </div>
      </div>
    </Drawer>
  );
}
