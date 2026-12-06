import * as stylex from '@stylexjs/stylex';
import { tokens } from '../tokens.stylex';
import { Icon, type IconName } from './Icon';

export type StatusPillTone = 'ok' | 'warn' | 'crit' | 'info' | 'neutral';

export interface StatusPillProps {
  tone?: StatusPillTone;
  label: string;
  pulse?: boolean;
  icon?: IconName;
}

const pulseAnimation = stylex.keyframes({
  '0%': { opacity: 1, transform: 'scale(1)' },
  '50%': { opacity: 0.45, transform: 'scale(0.85)' },
  '100%': { opacity: 1, transform: 'scale(1)' },
});

const styles = stylex.create({
  pill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    paddingBlock: '3px',
    paddingInline: '10px',
    borderRadius: tokens.radiusPill,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderSubtle,
    fontSize: '12px',
    fontWeight: 600,
    fontFamily: tokens.fontSans,
    lineHeight: 1.3,
    whiteSpace: 'nowrap',
  },
  dot: {
    width: '7px',
    height: '7px',
    borderRadius: tokens.radiusPill,
    flexShrink: 0,
  },
  dotPulse: {
    animationName: pulseAnimation,
    animationDuration: '1.8s',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
    '@media (prefers-reduced-motion: reduce)': {
      animationName: 'none',
    },
  },
  toneOk: {
    backgroundColor: tokens.statusOkSoft,
    borderColor: tokens.statusOkSoft,
    color: tokens.statusOk,
  },
  dotOk: {
    backgroundColor: tokens.statusOk,
  },
  toneWarn: {
    backgroundColor: tokens.statusWarnSoft,
    borderColor: tokens.statusWarnSoft,
    color: tokens.statusWarn,
  },
  dotWarn: {
    backgroundColor: tokens.statusWarn,
  },
  toneCrit: {
    backgroundColor: tokens.statusCritSoft,
    borderColor: tokens.statusCritSoft,
    color: tokens.statusCrit,
  },
  dotCrit: {
    backgroundColor: tokens.statusCrit,
  },
  toneInfo: {
    backgroundColor: tokens.accentSecondarySoft,
    borderColor: tokens.accentSecondarySoft,
    color: tokens.accentSecondary,
  },
  dotInfo: {
    backgroundColor: tokens.accentSecondary,
  },
  toneNeutral: {
    backgroundColor: tokens.bgSurfaceElevated,
    borderColor: tokens.borderSubtle,
    color: tokens.textSecondary,
  },
  dotNeutral: {
    backgroundColor: tokens.textMuted,
  },
});

export function StatusPill({ tone = 'neutral', label, pulse = false, icon }: StatusPillProps) {
  const pillToneStyle =
    tone === 'ok'
      ? styles.toneOk
      : tone === 'warn'
        ? styles.toneWarn
        : tone === 'crit'
          ? styles.toneCrit
          : tone === 'info'
            ? styles.toneInfo
            : styles.toneNeutral;

  const dotToneStyle =
    tone === 'ok'
      ? styles.dotOk
      : tone === 'warn'
        ? styles.dotWarn
        : tone === 'crit'
          ? styles.dotCrit
          : tone === 'info'
            ? styles.dotInfo
            : styles.dotNeutral;

  return (
    <span data-tone={tone} {...stylex.props(styles.pill, pillToneStyle)}>
      {icon ? (
        <Icon name={icon} size={14} />
      ) : (
        <span
          aria-hidden="true"
          {...stylex.props(styles.dot, dotToneStyle, pulse && styles.dotPulse)}
        />
      )}
      <span>{label}</span>
    </span>
  );
}
