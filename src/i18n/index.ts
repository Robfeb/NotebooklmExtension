import { en } from './locales/en';
import type { MessageKey } from './locales/en';
import { es } from './locales/es';

export type Locale = 'en' | 'es';

const dictionaries: Record<Locale, Record<MessageKey, string>> = { en, es };

export function detectLocale(): Locale {
  const lang = typeof navigator !== 'undefined' ? navigator.language ?? '' : '';
  return lang.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  let template: string = dictionaries[locale][key] ?? dictionaries.en[key] ?? key;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      template = template.split(`{${name}}`).join(String(value));
    }
  }
  return template;
}

let currentLocale: Locale | null = null;

export function getLocale(): Locale {
  if (currentLocale === null) currentLocale = detectLocale();
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  currentLocale = locale;
}

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  return translate(getLocale(), key, params);
}
