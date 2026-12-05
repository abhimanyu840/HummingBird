import * as stylex from '@stylexjs/stylex';
import { tokens } from './tokens.stylex';

export const darkTheme = stylex.createTheme(tokens, {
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
});

export const lightTheme = stylex.createTheme(tokens, {
  bgCanvas: '#f8fafc',
  bgSurface: '#ffffff',
  bgSurfaceElevated: '#f1f5f9',
  bgSurfaceHover: '#e2e8f0',
  bgInput: '#ffffff',
  bgSkeletonBase: '#e2e8f0',
  bgSkeletonHighlight: '#f1f5f9',

  borderSubtle: '#e2e8f0',
  borderStrong: '#cbd5e1',

  textPrimary: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#475569',
  textOnAccent: '#ffffff',

  accentPrimary: '#0284c7',
  accentPrimaryHover: '#0369a1',
  accentSoft: 'rgba(2, 132, 199, 0.12)',

  statusOk: '#059669',
  statusOkSoft: 'rgba(5, 150, 105, 0.12)',
  statusWarn: '#d97706',
  statusWarnSoft: 'rgba(217, 119, 6, 0.12)',
  statusCrit: '#dc2626',
  statusCritSoft: 'rgba(220, 38, 38, 0.12)',

  chartGrid: '#e2e8f0',
  chartAxis: '#64748b',
  chartTooltipBg: '#ffffff',
});
