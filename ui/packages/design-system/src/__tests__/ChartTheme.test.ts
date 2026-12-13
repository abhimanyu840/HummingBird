import { describe, expect, it, vi } from 'vitest';
import {
  COLORBLIND_DARK_PALETTE,
  COLORBLIND_LIGHT_PALETTE,
  getBaseChartTheme,
  prefersReducedMotion,
} from '../charts/chartTheme';

describe('chartTheme', () => {
  it('provides at least 8 distinct colors in both dark and light palettes', () => {
    expect(COLORBLIND_DARK_PALETTE.length).toBeGreaterThanOrEqual(8);
    expect(COLORBLIND_LIGHT_PALETTE.length).toBeGreaterThanOrEqual(8);
    expect(new Set(COLORBLIND_DARK_PALETTE).size).toBe(COLORBLIND_DARK_PALETTE.length);
    expect(new Set(COLORBLIND_LIGHT_PALETTE).size).toBe(COLORBLIND_LIGHT_PALETTE.length);
    expect(COLORBLIND_DARK_PALETTE[0]).toBe('#14B8A6');
  });

  it('returns WCAG AA axis label colors for dark and light themes', () => {
    const dark = getBaseChartTheme('dark', { reducedMotion: false });
    const light = getBaseChartTheme('light', { reducedMotion: false });

    expect(dark.xAxis.axisLabel.color).toBe('#8B94A3');
    expect(dark.yAxis.axisLabel.color).toBe('#8B94A3');
    expect(light.xAxis.axisLabel.color).toBe('#475569');
    expect(light.yAxis.axisLabel.color).toBe('#475569');
    expect(dark.color).toEqual([...COLORBLIND_DARK_PALETTE]);
    expect(light.color).toEqual([...COLORBLIND_LIGHT_PALETTE]);
  });

  it('disables animations when reducedMotion is true', () => {
    const animated = getBaseChartTheme('dark', { reducedMotion: false });
    const reduced = getBaseChartTheme('dark', { reducedMotion: true });

    expect(animated.animation).toBe(true);
    expect(animated.animationDuration).toBe(250);
    expect(reduced.animation).toBe(false);
    expect(reduced.animationDuration).toBe(0);
  });

  it('prefersReducedMotion reads window.matchMedia safely', () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    expect(prefersReducedMotion()).toBe(true);

    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    expect(prefersReducedMotion()).toBe(false);

    window.matchMedia = originalMatchMedia;
  });
});
