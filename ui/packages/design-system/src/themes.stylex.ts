import * as stylex from '@stylexjs/stylex';
import { tokens } from './tokens.stylex';

export const darkTheme = stylex.createTheme(tokens, {
  bgCanvas: '#121417',
  bgSurface: '#181B20',
  bgSurfaceElevated: '#1E2228',
  bgSurfaceHover: '#262B33',
  bgInput: '#0F1114',
  bgSkeletonBase: '#1E2228',
  bgSkeletonHighlight: '#2A2F38',

  borderSubtle: '#2A2F38',
  borderStrong: '#3A414D',

  textPrimary: '#F3F5F7',
  textSecondary: '#B8C0CC',
  textMuted: '#8B94A3',
  textOnAccent: '#04121D',

  accentPrimary: '#14B8A6',
  accentPrimaryHover: '#2DD4BF',
  accentSoft: 'rgba(20, 184, 166, 0.14)',
  accentSecondary: '#3B82F6',
  accentSecondarySoft: 'rgba(59, 130, 246, 0.14)',

  statusOk: '#10B981',
  statusOkSoft: 'rgba(16, 185, 129, 0.14)',
  statusWarn: '#F59E0B',
  statusWarnSoft: 'rgba(245, 158, 11, 0.15)',
  statusCrit: '#EF4444',
  statusCritSoft: 'rgba(239, 68, 68, 0.15)',

  chartGrid: '#242933',
  chartAxis: '#64748B',
  chartTooltipBg: '#1E2228',
});

export const lightTheme = stylex.createTheme(tokens, {
  bgCanvas: '#F5F6F8',
  bgSurface: '#FFFFFF',
  bgSurfaceElevated: '#F0F2F5',
  bgSurfaceHover: '#E6E9EF',
  bgInput: '#FFFFFF',
  bgSkeletonBase: '#E6E9EF',
  bgSkeletonHighlight: '#F5F6F8',

  borderSubtle: '#E2E6ED',
  borderStrong: '#CBD2DF',

  textPrimary: '#14171C',
  textSecondary: '#475161',
  textMuted: '#5E6778',
  textOnAccent: '#FFFFFF',

  accentPrimary: '#0F766E',
  accentPrimaryHover: '#115E59',
  accentSoft: 'rgba(15, 118, 110, 0.10)',
  accentSecondary: '#2563EB',
  accentSecondarySoft: 'rgba(37, 99, 235, 0.10)',

  statusOk: '#047857',
  statusOkSoft: 'rgba(4, 120, 87, 0.12)',
  statusWarn: '#B45309',
  statusWarnSoft: 'rgba(180, 83, 9, 0.12)',
  statusCrit: '#DC2626',
  statusCritSoft: 'rgba(220, 38, 38, 0.12)',

  chartGrid: '#E2E6ED',
  chartAxis: '#64748B',
  chartTooltipBg: '#FFFFFF',
});
