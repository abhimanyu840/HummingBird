import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import * as stylex from '@stylexjs/stylex';
import type { ResolvedTheme } from '@hummingbird/shell';
import type { MetricPoint } from './metricsApi';
import { metricsStyles } from './metrics.stylex';

export interface MetricChartProps {
  points: MetricPoint[];
  metricName: string;
  unit: string;
  theme: ResolvedTheme;
}

export function MetricChart({ points, metricName, unit, theme }: MetricChartProps) {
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
    const seriesData = points.map((p) => [p.timestamp, p.value] as [string, number]);

    const lineColor = isDark ? '#38bdf8' : '#0284c7';
    const axisColor = isDark ? '#475569' : '#94a3b8';
    const labelColor = isDark ? '#94a3b8' : '#475569';
    const splitColor = isDark ? '#1e293b' : '#e2e8f0';

    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: isDark ? '#0f172a' : '#ffffff',
        borderColor: isDark ? '#334155' : '#cbd5e1',
        textStyle: { color: isDark ? '#f8fafc' : '#0f172a', fontSize: 12 },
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
      series: [
        {
          name: metricName,
          type: 'line',
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2, color: lineColor },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: isDark ? 'rgba(56, 189, 248, 0.28)' : 'rgba(2, 132, 199, 0.22)' },
              { offset: 1, color: isDark ? 'rgba(56, 189, 248, 0.02)' : 'rgba(2, 132, 199, 0.02)' },
            ]),
          },
          data: seriesData,
        },
      ],
    });
  }, [points, metricName, unit, theme]);

  return (
    <div
      ref={containerRef}
      data-testid="metric-chart"
      {...stylex.props(metricsStyles.chartBox)}
    />
  );
}
