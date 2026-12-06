import * as stylex from '@stylexjs/stylex';
import { tokens } from './tokens.stylex';

export const darkTheme = stylex.createTheme(tokens, {
  bgCanvas: '#050505',
  bgSurface: '#0A0A0A',
  bgSurfaceElevated: '#111111',
  bgSurfaceHover: '#1A1A1E',
  bgInput: '#08080A',
  bgSkeletonBase: '#111111',
  bgSkeletonHighlight: '#1C1C20',

  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.14)',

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
  statusCrit: '#F87171',
  statusCritSoft: 'rgba(239, 68, 68, 0.15)',

  chartGrid: 'rgba(255, 255, 255, 0.07)',
  chartAxis: '#737B8C',
  chartTooltipBg: '#111111',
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

  accentPrimary: '#0B5E57',
  accentPrimaryHover: '#094C46',
  accentSoft: 'rgba(15, 118, 110, 0.10)',
  accentSecondary: '#1D4ED8',
  accentSecondarySoft: 'rgba(37, 99, 235, 0.10)',

  statusOk: '#065F46',
  statusOkSoft: 'rgba(4, 120, 87, 0.12)',
  statusWarn: '#92400E',
  statusWarnSoft: 'rgba(180, 83, 9, 0.12)',
  statusCrit: '#B91C1C',
  statusCritSoft: 'rgba(220, 38, 38, 0.12)',

  chartGrid: '#E2E6ED',
  chartAxis: '#64748B',
  chartTooltipBg: '#FFFFFF',
});
