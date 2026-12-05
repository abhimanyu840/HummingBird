import * as stylex from '@stylexjs/stylex';
import { tokens } from '@hummingbird/design-system/tokens.stylex';

export const hostsStyles = stylex.create({
  stack: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceLg,
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceMd,
  },
  title: {
    margin: 0,
    fontSize: '16px',
    fontWeight: 700,
    color: tokens.textPrimary,
  },
  th: {
    paddingBlock: '11px',
    paddingInline: '14px',
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: tokens.borderStrong,
    backgroundColor: tokens.bgSurfaceElevated,
    color: tokens.textMuted,
    fontSize: '12px',
    fontWeight: 600,
  },
  td: {
    paddingBlock: '11px',
    paddingInline: '14px',
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: tokens.borderSubtle,
    color: tokens.textPrimary,
  },
  monoCell: {
    fontFamily: tokens.fontMono,
    fontVariantNumeric: 'tabular-nums',
  },
  actions: {
    display: 'flex',
    gap: tokens.spaceSm,
  },
  errorBanner: {
    padding: tokens.spaceMd,
    borderRadius: tokens.radiusMd,
    backgroundColor: tokens.statusCritSoft,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.statusCrit,
    color: tokens.statusCrit,
    fontSize: '13px',
  },
});
