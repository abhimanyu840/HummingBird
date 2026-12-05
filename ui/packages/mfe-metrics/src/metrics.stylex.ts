import * as stylex from '@stylexjs/stylex';
import { tokens } from '@hummingbird/design-system/tokens.stylex';

export const metricsStyles = stylex.create({
  stack: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceLg,
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: tokens.spaceMd,
  },
  fieldGroup: {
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
  windowRow: {
    display: 'inline-flex',
    gap: '6px',
  },
  chartBox: {
    width: '100%',
    height: '380px',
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
  metaRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: tokens.spaceSm,
  },
  chartTitle: {
    margin: 0,
    fontSize: '15px',
    fontWeight: 600,
    fontFamily: tokens.fontMono,
    fontVariantNumeric: 'tabular-nums',
    color: tokens.textPrimary,
  },
  pointCount: {
    fontSize: '12px',
    fontFamily: tokens.fontMono,
    fontVariantNumeric: 'tabular-nums',
    color: tokens.textMuted,
  },
});
