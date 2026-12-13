import type { ReactNode } from 'react';

export type EmptyIllustrationKind =
  | 'no-data'
  | 'no-results'
  | 'no-alerts'
  | 'no-hosts'
  | 'error';

export interface EmptyIllustrationProps {
  kind: EmptyIllustrationKind;
  size?: number;
  className?: string;
}

function renderArtwork(kind: EmptyIllustrationKind): ReactNode {
  switch (kind) {
    case 'no-data':
      return (
        <>
          <rect
            x="16"
            y="14"
            width="88"
            height="52"
            rx="6"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1.5"
          />
          <path
            d="M28 52L46 36L60 46L78 28L92 38"
            stroke="currentColor"
            strokeOpacity="0.65"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="78" cy="28" r="3" fill="currentColor" fillOpacity="0.7" />
        </>
      );
    case 'no-results':
      return (
        <>
          <circle
            cx="54"
            cy="36"
            r="18"
            stroke="currentColor"
            strokeOpacity="0.55"
            strokeWidth="2"
          />
          <path
            d="M67 49L82 64"
            stroke="currentColor"
            strokeOpacity="0.7"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M47 36H61"
            stroke="currentColor"
            strokeOpacity="0.4"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      );
    case 'no-alerts':
      return (
        <>
          <path
            d="M60 14L84 24V40C84 53 73 63 60 67C47 63 36 53 36 40V24L60 14Z"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="1.75"
          />
          <path
            d="M50 40L57 47L71 33"
            stroke="currentColor"
            strokeOpacity="0.75"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );
    case 'no-hosts':
      return (
        <>
          <rect
            x="26"
            y="16"
            width="68"
            height="20"
            rx="4"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.75"
          />
          <rect
            x="26"
            y="44"
            width="68"
            height="20"
            rx="4"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1.75"
          />
          <circle cx="37" cy="26" r="2.5" fill="currentColor" fillOpacity="0.65" />
          <circle cx="37" cy="54" r="2.5" fill="currentColor" fillOpacity="0.4" />
          <path
            d="M48 26H82M48 54H74"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      );
    case 'error':
      return (
        <>
          <path
            d="M60 14L94 64H26L60 14Z"
            stroke="currentColor"
            strokeOpacity="0.5"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M60 33V47"
            stroke="currentColor"
            strokeOpacity="0.8"
            strokeWidth="2.25"
            strokeLinecap="round"
          />
          <circle cx="60" cy="55" r="2" fill="currentColor" fillOpacity="0.85" />
        </>
      );
  }
}

export function EmptyIllustration({
  kind,
  size = 80,
  className,
}: EmptyIllustrationProps) {
  const width = Math.round(size * 1.5);
  return (
    <svg
      aria-hidden="true"
      data-illustration={kind}
      viewBox="0 0 120 80"
      width={width}
      height={size}
      fill="none"
      className={className}
    >
      {renderArtwork(kind)}
    </svg>
  );
}
