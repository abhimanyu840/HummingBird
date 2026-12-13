export const COLORBLIND_DARK_PALETTE: readonly string[] = [
  '#14B8A6',
  '#E69F00',
  '#56B4E9',
  '#F0E442',
  '#009E73',
  '#CC79A7',
  '#60A5FA',
  '#D55E00',
];

export const COLORBLIND_LIGHT_PALETTE: readonly string[] = [
  '#0B5E57',
  '#B45309',
  '#0369A1',
  '#A16207',
  '#047857',
  '#9D174D',
  '#1D4ED8',
  '#C2410C',
];

export interface ChartThemeOptions {
  reducedMotion?: boolean;
  highContrast?: boolean;
  colorBlindMode?: 'standard' | 'high-differentiation';
}

export interface ChartTheme {
  color: string[];
  animation: boolean;
  animationDuration: number;
  textStyle: {
    fontFamily: string;
    fontSize: number;
    color: string;
  };
  grid: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    containLabel: boolean;
  };
  tooltip: {
    trigger: 'axis';
    backgroundColor: string;
    borderColor: string;
    borderWidth: number;
    textStyle: {
      color: string;
      fontSize: number;
    };
  };
  legend: {
    textStyle: {
      color: string;
      fontSize: number;
    };
  };
  xAxis: {
    axisLabel: {
      color: string;
      fontSize: number;
    };
    axisLine: {
      lineStyle: {
        color: string;
      };
    };
    splitLine: {
      lineStyle: {
        color: string;
      };
    };
  };
  yAxis: {
    axisLabel: {
      color: string;
      fontSize: number;
    };
    axisLine: {
      lineStyle: {
        color: string;
      };
    };
    splitLine: {
      lineStyle: {
        color: string;
      };
    };
  };
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function getBaseChartTheme(
  theme: 'dark' | 'light',
  options?: ChartThemeOptions,
): ChartTheme {
  const reduced = options?.reducedMotion ?? prefersReducedMotion();
  const highContrast = options?.highContrast ?? false;
  const colorBlindMode = options?.colorBlindMode ?? 'standard';
  const isDark = theme === 'dark';
  const axisLabelColor = highContrast
    ? isDark
      ? '#E2E8F0'
      : '#0F172A'
    : isDark
      ? '#8B94A3'
      : '#475569';
  const axisLineColor = highContrast
    ? isDark
      ? '#FFFFFF'
      : '#000000'
    : isDark
      ? 'rgba(255, 255, 255, 0.14)'
      : '#CBD2DF';
  const splitLineColor = highContrast
    ? isDark
      ? '#475569'
      : '#64748B'
    : isDark
      ? 'rgba(255, 255, 255, 0.07)'
      : '#E2E6ED';
  const textColor = highContrast
    ? isDark
      ? '#FFFFFF'
      : '#000000'
    : isDark
      ? '#B8C0CC'
      : '#475161';

  const basePalette = isDark ? COLORBLIND_DARK_PALETTE : COLORBLIND_LIGHT_PALETTE;
  const color =
    colorBlindMode === 'high-differentiation'
      ? [basePalette[1], basePalette[2], basePalette[4], basePalette[7], basePalette[5], basePalette[0], basePalette[3], basePalette[6]]
      : [...basePalette];

  return {
    color,
    animation: !reduced,
    animationDuration: reduced ? 0 : 250,
    textStyle: {
      fontFamily:
        '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontSize: 12,
      color: textColor,
    },
    grid: {
      left: 48,
      right: 16,
      top: 28,
      bottom: 28,
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: highContrast
        ? isDark
          ? '#000000'
          : '#FFFFFF'
        : isDark
          ? '#111111'
          : '#FFFFFF',
      borderColor: axisLineColor,
      borderWidth: highContrast ? 2 : 1,
      textStyle: {
        color: highContrast
          ? isDark
            ? '#FFFFFF'
            : '#000000'
          : isDark
            ? '#F3F5F7'
            : '#14171C',
        fontSize: 12,
      },
    },
    legend: {
      textStyle: {
        color: textColor,
        fontSize: 12,
      },
    },
    xAxis: {
      axisLabel: {
        color: axisLabelColor,
        fontSize: 11,
      },
      axisLine: {
        lineStyle: {
          color: axisLineColor,
        },
      },
      splitLine: {
        lineStyle: {
          color: splitLineColor,
        },
      },
    },
    yAxis: {
      axisLabel: {
        color: axisLabelColor,
        fontSize: 11,
      },
      axisLine: {
        lineStyle: {
          color: axisLineColor,
        },
      },
      splitLine: {
        lineStyle: {
          color: splitLineColor,
        },
      },
    },
  };
}
