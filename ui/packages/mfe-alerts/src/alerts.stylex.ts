import * as stylex from '@stylexjs/stylex';
import { tokens } from '@hummingbird/design-system/tokens.stylex';

export const alertsStyles = stylex.create({
  stack: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceLg,
  },
  title: {
    margin: '0 0 12px 0',
    fontSize: '16px',
    fontWeight: 700,
    color: tokens.textPrimary,
  },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
    gap: tokens.spaceMd,
    alignItems: 'end',
  },
  label: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    fontSize: '12px',
    fontWeight: 600,
    color: tokens.textMuted,
  },
  ruleCard: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceMd,
  },
  ruleTitle: {
    margin: 0,
    fontSize: '15px',
    fontWeight: 600,
    color: tokens.textPrimary,
  },
  ruleExpr: {
    margin: '4px 0 0',
    fontSize: '12px',
    fontFamily: tokens.fontMono,
    fontVariantNumeric: 'tabular-nums',
    color: tokens.textMuted,
  },
  actions: {
    display: 'flex',
    alignItems: 'center',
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
