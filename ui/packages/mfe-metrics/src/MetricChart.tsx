import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import * as stylex from '@stylexjs/stylex';
import type { ResolvedTheme } from '@hummingbird/shell';
import type { MetricPoint, PromqlMatrixSeries } from './metricsApi';
import { metricsStyles } from './metrics.stylex';

export interface MetricChartProps {
  points: MetricPoint[];
  matrixSeries?: PromqlMatrixSeries[];
  metricName: string;
  unit: string;
  theme: ResolvedTheme;
}

const DARK_PALETTE = ['#14B8A6', '#38BDF8', '#F59E0B', '#A855F7', '#EC4899'];
const LIGHT_PALETTE = ['#0D9488', '#0284C7', '#D97706', '#7C3AED', '#DB2777'];

function formatSeriesLabel(metric: Record<string, string>, fallback: string): string {
  const name = metric.__name__ ?? fallback;
  const labels = Object.entries(metric)
    .filter(([k]) => k !== '__name__')
    .map(([k, v]) => `${k}="${v}"`);
  return labels.length > 0 ? `${name}{${labels.join(',')}}` : name;
}

export function MetricChart({
  points,
  matrixSeries = [],
  metricName,
  unit,
  theme,
}: MetricChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return;
    }

    if (!chartRef.current) {
      chartRef.current = echarts.init(el);
    }
    const chart = chartRef.current;

    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) {
      return;
    }

    const isDark = theme === 'dark';
    const isPercent = unit === '%';
    const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
    const primaryLineColor = palette[0];
    const axisColor = isDark ? '#3B4252' : '#CBD5E1';
    const labelColor = isDark ? '#9AA4B2' : '#526071';
    const splitColor = isDark ? 'rgba(255, 255, 255, 0.07)' : '#E2E8F0';

    const series: echarts.SeriesOption[] =
      matrixSeries.length > 0
        ? matrixSeries.map((entry, idx) => {
            const color = palette[idx % palette.length];
            return {
              name: formatSeriesLabel(entry.metric, metricName),
              type: 'line',
              smooth: true,
              showSymbol: false,
              lineStyle: { width: 2, color },
              areaStyle:
                idx === 0
                  ? {
                      color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                        {
                          offset: 0,
                          color: isDark ? 'rgba(20, 184, 166, 0.24)' : 'rgba(13, 148, 136, 0.18)',
                        },
                        {
                          offset: 1,
                          color: isDark ? 'rgba(20, 184, 166, 0.02)' : 'rgba(13, 148, 136, 0.02)',
                        },
                      ]),
                    }
                  : undefined,
              data: entry.values.map(([tsSec, valStr]) => [
                new Date(tsSec * 1000).toISOString(),
                Number(valStr),
              ]),
            };
          })
        : [
            {
              name: metricName,
              type: 'line',
              smooth: true,
              showSymbol: false,
              lineStyle: { width: 2, color: primaryLineColor },
              areaStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  {
                    offset: 0,
                    color: isDark ? 'rgba(20, 184, 166, 0.26)' : 'rgba(13, 148, 136, 0.2)',
                  },
                  {
                    offset: 1,
                    color: isDark ? 'rgba(20, 184, 166, 0.02)' : 'rgba(13, 148, 136, 0.02)',
                  },
                ]),
              },
              data: points.map((p) => [p.timestamp, p.value] as [string, number]),
            },
          ];

    chart.setOption(
      {
        backgroundColor: 'transparent',
        tooltip: {
          trigger: 'axis',
          backgroundColor: isDark ? '#111111' : '#FFFFFF',
          borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#DCE1E8',
          textStyle: { color: isDark ? '#F1F5F9' : '#111827', fontSize: 12 },
        },
        grid: { left: 52, right: 24, top: 28, bottom: 36 },
        xAxis: {
          type: 'time',
          axisLine: { lineStyle: { color: axisColor } },
          axisLabel: { color: labelColor },
          splitLine: { show: false },
        },
        yAxis: {
          type: 'value',
          name: unit || undefined,
          min: isPercent ? 0 : undefined,
          max: isPercent ? 100 : undefined,
          axisLine: { lineStyle: { color: axisColor } },
          axisLabel: { color: labelColor },
          splitLine: { lineStyle: { color: splitColor } },
        },
        series,
      },
      true,
    );
  }, [points, matrixSeries, metricName, unit, theme]);

  return (
    <div
      ref={containerRef}
      data-testid="metric-chart"
      {...stylex.props(metricsStyles.chartBox)}
    />
  );
}
