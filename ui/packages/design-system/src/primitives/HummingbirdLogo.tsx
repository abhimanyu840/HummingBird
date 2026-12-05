import { useId } from 'react';

export interface HummingbirdLogoProps {
  size?: number;
  className?: string;
}

export function HummingbirdLogo({ size = 28, className }: HummingbirdLogoProps) {
  const gradId = useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      data-testid="hummingbird-logo"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="6" x2="32" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="55%" stopColor="#14B8A6" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>
      {/* Upper wing sweep */}
      <path
        d="M5 7.5L20.5 15.5L13.5 19.5L5 7.5Z"
        fill={`url(#${gradId})`}
        opacity="0.92"
      />
      {/* Secondary inner wing */}
      <path
        d="M8.5 14L19 16.5L14 23L8.5 14Z"
        fill="#14B8A6"
        opacity="0.78"
      />
      {/* Body & tail */}
      <path
        d="M14 23L19 16.5L25.5 13.5L22.5 22L12.5 30.5L14 23Z"
        fill={`url(#${gradId})`}
      />
      {/* Head & precision beak */}
      <path
        d="M20.5 13.5C20.5 11.5 22.1 10 24.1 10C25.3 10 26.3 10.6 27 11.5L32.5 11.8L26.8 14.3L22.5 16L20.5 13.5Z"
        fill="#2DD4BF"
      />
    </svg>
  );
}
