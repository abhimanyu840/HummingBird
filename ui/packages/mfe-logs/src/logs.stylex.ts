import * as stylex from '@stylexjs/stylex';
import { tokens } from '@hummingbird/design-system/tokens.stylex';

export const logsStyles = stylex.create({
  stack: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceLg,
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: tokens.spaceMd,
  },
  label: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    fontSize: '12px',
    fontWeight: 600,
    color: tokens.textMuted,
  },
  th: {
    paddingBlock: '10px',
    paddingInline: '12px',
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: tokens.borderStrong,
    backgroundColor: tokens.bgSurfaceElevated,
    color: tokens.textMuted,
    fontSize: '12px',
    fontWeight: 600,
  },
  td: {
    paddingBlock: '9px',
    paddingInline: '12px',
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: tokens.borderSubtle,
    color: tokens.textPrimary,
    verticalAlign: 'top',
  },
  mono: {
    fontFamily: tokens.fontMono,
    fontVariantNumeric: 'tabular-nums',
    fontSize: '12px',
  },
  bodyCell: {
    fontFamily: tokens.fontMono,
    fontSize: '12px',
    wordBreak: 'break-word',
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
