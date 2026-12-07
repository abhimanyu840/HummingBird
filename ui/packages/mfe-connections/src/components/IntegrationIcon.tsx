import type { IntegrationIconId } from '../catalog/integrationCatalog';

export interface IntegrationIconProps {
  iconId: IntegrationIconId;
  size?: number;
}

export function IntegrationIcon({ iconId, size = 24 }: IntegrationIconProps) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (iconId) {
    case 'server':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="6" rx="1.5" />
          <rect x="3" y="14" width="18" height="6" rx="1.5" />
          <circle cx="7" cy="7" r="1" fill="currentColor" stroke="none" />
          <circle cx="7" cy="17" r="1" fill="currentColor" stroke="none" />
          <path d="M11 7h6M11 17h6" />
        </svg>
      );
    case 'snmp':
      return (
        <svg {...common}>
          <rect x="3" y="9" width="18" height="6" rx="1.5" />
          <path d="M7 9V5M12 9V4M17 9V5M7 15v4M12 15v5M17 15v4" />
          <circle cx="7" cy="12" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="11" cy="12" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'winrm':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="8" height="7" rx="1" />
          <rect x="13" y="4" width="8" height="7" rx="1" />
          <rect x="3" y="13" width="8" height="7" rx="1" />
          <rect x="13" y="13" width="8" height="7" rx="1" />
        </svg>
      );
    case 'ssh':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M7 9l3 3-3 3M12 15h5" />
        </svg>
      );
    case 'k8s':
      return (
        <svg {...common}>
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M12 3v6.5M20 7.5l-5.5 3.2M20 16.5l-5.5-3.2M12 21v-6.5M4 16.5l5.5-3.2M4 7.5l5.5 3.2" />
        </svg>
      );
    case 'redfish':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="6.5" rx="8" ry="3" />
          <path d="M4 6.5v5c0 1.66 3.58 3 8 3s8-1.34 8-3v-5" />
          <path d="M4 11.5v5c0 1.66 3.58 3 8 3s8-1.34 8-3v-5" />
        </svg>
      );
    case 'cloud':
      return (
        <svg {...common}>
          <path d="M6.5 18h11a4 4 0 0 0 .8-7.92A5.5 5.5 0 0 0 7.7 8.4 4.5 4.5 0 0 0 6.5 18z" />
        </svg>
      );
    case 'servicenow':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="3" />
          <path d="M7.5 16.5a6.5 6.5 0 0 1 9 0" />
        </svg>
      );
    case 'dynatrace':
      return (
        <svg {...common}>
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <circle cx="18" cy="18" r="2.5" />
          <path d="M8.3 10.9l7.4-3.8M8.3 13.1l7.4 3.8" />
        </svg>
      );
    case 'manageengine':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
        </svg>
      );
    case 'json':
      return (
        <svg {...common}>
          <path d="M8 4C6.5 4 6 5 6 6.5v3c0 1-.8 2-2 2.5 1.2.5 2 1.5 2 2.5v3C6 19 6.5 20 8 20" />
          <path d="M16 4c1.5 0 2 1 2 2.5v3c0 1 .8 2 2 2.5-1.2.5-2 1.5-2 2.5v3c0 1.5-.5 2.5-2 2.5" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'otlp':
      return (
        <svg {...common}>
          <path d="M4 17l5-5 4 4 7-8" />
          <circle cx="4" cy="17" r="1.5" />
          <circle cx="9" cy="12" r="1.5" />
          <circle cx="13" cy="16" r="1.5" />
          <circle cx="20" cy="8" r="1.5" />
        </svg>
      );
    case 'prometheus':
      return (
        <svg {...common}>
          <path d="M12 3c2.5 3 4 5.2 4 8a4 4 0 1 1-8 0c0-2.8 1.5-5 4-8z" />
          <path d="M7 18h10M9 21h6" />
        </svg>
      );
    case 'slack':
      return (
        <svg {...common}>
          <path d="M9 4v16M15 4v16M4 9h16M4 15h16" />
        </svg>
      );
    case 'pagerduty':
      return (
        <svg {...common}>
          <path d="M7 20V5h6a4.5 4.5 0 0 1 0 9H7" />
        </svg>
      );
    case 'teams':
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3" />
          <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
          <circle cx="17" cy="9" r="2" />
          <path d="M16 14.5a4 4 0 0 1 4.5 4.5" />
        </svg>
      );
    case 'webhook':
      return (
        <svg {...common}>
          <circle cx="7" cy="17" r="2.5" />
          <circle cx="17" cy="17" r="2.5" />
          <circle cx="12" cy="6" r="2.5" />
          <path d="M12 8.5v4.5l-3.2 2.2M12 13l3.2 2.2" />
        </svg>
      );
    case 'email':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        </svg>
      );
  }
}
