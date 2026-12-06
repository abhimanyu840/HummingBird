import enDictionary from './en.json';

export type EnDictionary = typeof enDictionary;

export { enDictionary };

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

export function t(key: string, vars?: Record<string, string | number>): string {
  const value = resolvePath(enDictionary, key);
  if (typeof value !== 'string') {
    return key;
  }
  if (!vars) {
    return value;
  }
  return value.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
    const replacement = vars[name];
    return replacement !== undefined ? String(replacement) : '';
  });
}

export function useI18n() {
  return {
    t,
    dictionary: enDictionary,
  };
}
