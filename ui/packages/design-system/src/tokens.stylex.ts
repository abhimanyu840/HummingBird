import * as stylex from '@stylexjs/stylex';

export const tokens = stylex.defineVars({
  bgCanvas: '#090d16',
  bgSurface: '#111827',
  bgSurfaceElevated: '#162032',
  bgSurfaceHover: '#1d293d',
  bgInput: '#0d1422',
  bgSkeletonBase: '#172030',
  bgSkeletonHighlight: '#24324a',

  borderSubtle: '#1f2937',
  borderStrong: '#334155',

  textPrimary: '#f1f5f9',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  textOnAccent: '#04121d',

  accentPrimary: '#38bdf8',
  accentPrimaryHover: '#7dd3fc',
  accentSoft: 'rgba(56, 189, 248, 0.14)',

  statusOk: '#10b981',
  statusOkSoft: 'rgba(16, 185, 129, 0.14)',
  statusWarn: '#f59e0b',
  statusWarnSoft: 'rgba(245, 158, 11, 0.15)',
  statusCrit: '#ef4444',
  statusCritSoft: 'rgba(239, 68, 68, 0.15)',

  chartGrid: '#1e293b',
  chartAxis: '#475569',
  chartTooltipBg: '#0f172a',

  fontSans:
    'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  fontMono:
    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',

  radiusSm: '6px',
  radiusMd: '10px',
  radiusLg: '14px',
  radiusPill: '9999px',

  spaceXs: '4px',
  spaceSm: '8px',
  spaceMd: '14px',
  spaceLg: '20px',
  spaceXl: '28px',
});
