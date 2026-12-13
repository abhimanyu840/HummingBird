import enDictionary from './en.json';
import esDictionary from './es.json';
import { useAppSelector } from '../store/store';

export type EnDictionary = typeof enDictionary;

export const SUPPORTED_LOCALES = ['en', 'es'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const RTL_LOCALES = new Set(['ar', 'he', 'fa', 'ur']);

export { enDictionary, esDictionary };

const DICTIONARIES: Record<SupportedLocale, EnDictionary> = {
  en: enDictionary,
  es: esDictionary as EnDictionary,
};

let activeLocale: SupportedLocale = 'en';

export function normalizeLocale(locale?: string | null): SupportedLocale {
  if (!locale || typeof locale !== 'string') {
    return 'en';
  }
  const base = locale.trim().toLowerCase().split(/[-_]/)[0];
  if ((SUPPORTED_LOCALES as readonly string[]).includes(base)) {
    return base as SupportedLocale;
  }
  return 'en';
}

export function setActiveLocale(locale: string): SupportedLocale {
  activeLocale = normalizeLocale(locale);
  return activeLocale;
}

export function getActiveLocale(): SupportedLocale {
  return activeLocale;
}

export function getLocaleDirection(locale: string): 'ltr' | 'rtl' {
  const base = (locale || '').trim().toLowerCase().split(/[-_]/)[0];
  return RTL_LOCALES.has(base) ? 'rtl' : 'ltr';
}

function resolvePath(source: unknown, path: string): unknown {
  const segments = path.split('.');
  let current: unknown = source;
  for (const segment of segments) {
    if (current === null || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) {
    return template;
  }
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
    const replacement = vars[name];
    return replacement !== undefined ? String(replacement) : '';
  });
}

export function t(
  key: string,
  vars?: Record<string, string | number>,
  localeOverride?: string,
): string {
  const locale = localeOverride ? normalizeLocale(localeOverride) : activeLocale;
  const dict = DICTIONARIES[locale] ?? enDictionary;
  let value = resolvePath(dict, key);
  if (typeof value !== 'string' && locale !== 'en') {
    value = resolvePath(enDictionary, key);
  }
  if (typeof value !== 'string') {
    return key;
  }
  return interpolate(value, vars);
}

export function tp(
  key: string,
  count: number,
  vars?: Record<string, string | number>,
  localeOverride?: string,
): string {
  const locale = localeOverride ? normalizeLocale(localeOverride) : activeLocale;
  let rule: Intl.LDMLPluralRule = 'other';
  try {
    rule = new Intl.PluralRules(locale).select(count);
  } catch {
    rule = count === 1 ? 'one' : 'other';
  }

  const dict = DICTIONARIES[locale] ?? enDictionary;
  const candidates = [`${key}_${rule}`, `${key}_other`];
  let resolved: unknown;

  for (const candidate of candidates) {
    resolved = resolvePath(dict, candidate);
    if (typeof resolved === 'string') {
      break;
    }
  }

  if (typeof resolved !== 'string' && locale !== 'en') {
    for (const candidate of candidates) {
      resolved = resolvePath(enDictionary, candidate);
      if (typeof resolved === 'string') {
        break;
      }
    }
  }

  if (typeof resolved !== 'string') {
    return key;
  }

  return interpolate(resolved, { count, ...vars });
}

export function useI18n() {
  let storeLanguage: string | undefined;
  try {
    storeLanguage = useAppSelector((state) => state.uiShell?.language);
  } catch {
    storeLanguage = undefined;
  }
  const locale = storeLanguage ? normalizeLocale(storeLanguage) : activeLocale;
  const dir = getLocaleDirection(storeLanguage ?? locale);
  const dictionary = DICTIONARIES[locale] ?? enDictionary;

  return {
    t: (key: string, vars?: Record<string, string | number>, localeOverride?: string) =>
      t(key, vars, localeOverride ?? locale),
    tp: (
      key: string,
      count: number,
      vars?: Record<string, string | number>,
      localeOverride?: string,
    ) => tp(key, count, vars, localeOverride ?? locale),
    locale,
    dir,
    dictionary,
  };
}
