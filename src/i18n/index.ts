// Translation core (no React here, so the shared receipt builder can use it too).
import { en, type Key } from './en';
import { vi } from './vi';
import { ko } from './ko';

export type Lang = 'en' | 'vi' | 'ko';
export const LANGS: readonly Lang[] = ['en', 'vi', 'ko'];
export const DEFAULT_LANG: Lang = 'en';

export type Params = Record<string, string | number>;

const DICTS: Record<Lang, Record<Key, string>> = { en, vi, ko };

/** BCP-47 locale used for dates and times per language. */
const LOCALE: Record<Lang, string> = { en: 'en-GB', vi: 'vi-VN', ko: 'ko-KR' };

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

/** Fills {name} placeholders. Unknown placeholders are left as they are. */
export function fill(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

export function translate(lang: Lang, key: Key, params?: Params): string {
  return fill(DICTS[lang][key] ?? en[key], params);
}

/** Time of day in Hanoi time, formatted for the language (e.g. 14:05). */
export function formatTime(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/** Date in Hanoi time, formatted for the language (e.g. 01/12/2026). */
export function formatDate(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
}

/** Server error code -> translation key. Codes not listed here fall back to the server's English message. */
const CODE_KEYS: Record<string, Key> = {
  NETWORK: 'errNetwork',
  ROUND_CHANGED: 'errRoundChanged',
  ORDERS_LOCKED: 'errOrdersLocked',
  EDIT_LOCKED: 'errEditLocked',
  ROUND_NOT_OPEN: 'errRoundNotOpen',
  ROUND_NOT_LOCKED: 'errRoundNotLocked',
  NO_RACE_TO_RESET: 'errNoRaceToReset',
  RACE_OPTIONS_INVALID: 'errOptionsInvalid',
  LEGACY_DRAWN: 'errLegacyDrawn',
  OPTIONS_LOCKED: 'errOptionsLocked',
  WRONG_PIN: 'errWrongPin',
  RATE_LIMITED: 'errRateLimited',
  NEED_RACERS: 'needRacers',
};

/** The translation key and parameters for a server error code, or null when the code is unknown. */
export function errorKey(code: string, count?: number): { key: Key; params?: Params } | null {
  if (code === 'WAITING_PEOPLE') {
    const n = count ?? 1;
    return { key: n === 1 ? 'waitingOne' : 'waitingMany', params: { count: n } };
  }
  if (code === 'NEED_RACERS') return { key: 'needRacers', params: { count: count ?? 2 } };
  const key = CODE_KEYS[code];
  return key ? { key } : null;
}

/** Translated text for a server error code, or null if the code is not known (caller then uses the English message). */
export function translateErrorCode(lang: Lang, code: string, count?: number): string | null {
  const found = errorKey(code, count);
  return found ? translate(lang, found.key, found.params) : null;
}

const STORAGE_KEY = 'k8-lang';

/** The saved language on this device, or the default. Storage can be blocked, so every access is guarded. */
export function loadLang(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return isLang(saved) ? saved : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

export function saveLang(lang: Lang): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* storage unavailable: the choice lasts for this page only */
  }
}

export { en, vi, ko, type Key };
