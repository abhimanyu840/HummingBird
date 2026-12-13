import { useContext, useMemo } from 'react';
import { ReactReduxContext } from 'react-redux';
import type { RootState } from '../store/store';
import { getActiveLocale, normalizeLocale } from './index';

function toValidDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatWithIntlDateTime(
  date: Date,
  locale: string,
  timeZone: string | undefined,
  options: Intl.DateTimeFormatOptions,
): string {
  const safeLocale = normalizeLocale(locale);
  const resolvedTz = timeZone && timeZone.trim() ? timeZone.trim() : undefined;
  try {
    return new Intl.DateTimeFormat(safeLocale, {
      ...options,
      ...(resolvedTz ? { timeZone: resolvedTz } : {}),
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(safeLocale, {
      ...options,
      timeZone: 'UTC',
    }).format(date);
  }
}

export function formatDateTime(
  value: string | number | Date | null | undefined,
  locale: string = getActiveLocale(),
  timeZone?: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = toValidDate(value);
  if (!date) {
    return '—';
  }
  return formatWithIntlDateTime(date, locale, timeZone, {
    dateStyle: 'medium',
    timeStyle: 'short',
    ...options,
  });
}

export function formatDate(
  value: string | number | Date | null | undefined,
  locale: string = getActiveLocale(),
  timeZone?: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = toValidDate(value);
  if (!date) {
    return '—';
  }
  return formatWithIntlDateTime(date, locale, timeZone, {
    dateStyle: 'medium',
    ...options,
  });
}

export function formatTime(
  value: string | number | Date | null | undefined,
  locale: string = getActiveLocale(),
  timeZone?: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = toValidDate(value);
  if (!date) {
    return '—';
  }
  return formatWithIntlDateTime(date, locale, timeZone, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    ...options,
  });
}

export function formatNumber(
  value: number | null | undefined,
  locale: string = getActiveLocale(),
  options?: Intl.NumberFormatOptions,
): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  const safeLocale = normalizeLocale(locale);
  return new Intl.NumberFormat(safeLocale, options).format(value);
}

export function formatRelativeTime(
  value: string | number | Date,
  locale: string = getActiveLocale(),
  nowMs: number = Date.now(),
): string {
  const date = toValidDate(value);
  if (!date) {
    return '—';
  }
  const safeLocale = normalizeLocale(locale);
  const diffSeconds = Math.round((date.getTime() - nowMs) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(safeLocale, { numeric: 'auto' });

  if (absSeconds < 60) {
    return rtf.format(diffSeconds, 'second');
  }
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) {
    return rtf.format(diffMinutes, 'minute');
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) {
    return rtf.format(diffHours, 'hour');
  }
  const diffDays = Math.round(diffHours / 24);
  return rtf.format(diffDays, 'day');
}

export function useFormatters() {
  const reduxCtx = useContext(ReactReduxContext);
  const state = reduxCtx?.store?.getState() as RootState | undefined;
  const language = state?.uiShell?.language;
  const timeZone = state?.uiShell?.timezone;
  const locale = normalizeLocale(language ?? getActiveLocale());

  return useMemo(
    () => ({
      locale,
      timeZone,
      formatDateTime: (
        value: string | number | Date | null | undefined,
        options?: Intl.DateTimeFormatOptions,
      ) => formatDateTime(value, locale, timeZone, options),
      formatDate: (
        value: string | number | Date | null | undefined,
        options?: Intl.DateTimeFormatOptions,
      ) => formatDate(value, locale, timeZone, options),
      formatTime: (
        value: string | number | Date | null | undefined,
        options?: Intl.DateTimeFormatOptions,
      ) => formatTime(value, locale, timeZone, options),
      formatNumber: (value: number | null | undefined, options?: Intl.NumberFormatOptions) =>
        formatNumber(value, locale, options),
      formatRelativeTime: (value: string | number | Date, nowMs?: number) =>
        formatRelativeTime(value, locale, nowMs),
    }),
    [locale, timeZone],
  );
}
