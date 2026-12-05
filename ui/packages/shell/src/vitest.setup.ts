import { vi } from 'vitest';

vi.mock('@stylexjs/stylex', () => ({
  defineVars: <T extends Record<string, unknown>>(vars: T): T => vars,
  createTheme: (_vars: unknown, overrides: Record<string, unknown>) => overrides,
  create: <T extends Record<string, unknown>>(styles: T): T => styles,
  keyframes: () => 'stylex-keyframes-mock',
  props: (..._args: unknown[]) => ({ className: 'stylex-mock' }),
}));
