import { describe, expect, it } from 'vitest';
import { en, type Key } from '../src/i18n/en';
import { vi } from '../src/i18n/vi';
import { ko } from '../src/i18n/ko';
import { errorKey, fill, formatTime, translate, translateErrorCode } from '../src/i18n';
import { ApiError } from '../src/lib/api';
import { errorText } from '../src/lib/errors';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('dictionaries', () => {
  it('en, vi and ko have exactly the same keys', () => {
    const keys = Object.keys(en).sort();
    expect(Object.keys(vi).sort()).toEqual(keys);
    expect(Object.keys(ko).sort()).toEqual(keys);
  });

  it('every string is filled in (no empty translations)', () => {
    for (const dict of [en, vi, ko]) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim(), key).not.toBe('');
      }
    }
  });

  it('each translation uses the same placeholders as English', () => {
    for (const key of Object.keys(en) as Key[]) {
      expect(placeholders(vi[key]), `vi ${key}`).toEqual(placeholders(en[key]));
      expect(placeholders(ko[key]), `ko ${key}`).toEqual(placeholders(en[key]));
    }
  });

  it('translate fills placeholders', () => {
    expect(translate('en', 'submittedCount', { count: 7 })).toBe('7/11 submitted');
    expect(translate('vi', 'submittedCount', { count: 7 })).toBe('7/11 đã gửi');
    expect(translate('ko', 'submittedCount', { count: 7 })).toBe('7/11명 제출');
    expect(fill('Hello {name} {missing}', { name: 'Mr. Kim' })).toBe('Hello Mr. Kim {missing}');
  });

  it('dates use Hanoi time in each language', () => {
    // 02:21 UTC is 09:21 in Hanoi.
    expect(formatTime('2026-12-01T02:21:00Z', 'en')).toBe('09:21');
    expect(formatTime('2026-12-01T02:21:00Z', 'vi')).toBe('09:21');
    expect(formatTime('2026-12-01T02:21:00Z', 'ko')).toBe('09:21');
  });
});

describe('server error codes', () => {
  const codes = ['ROUND_CHANGED', 'ORDERS_LOCKED', 'EDIT_LOCKED', 'ROUND_NOT_OPEN', 'ROUND_NOT_LOCKED', 'NO_RACE_TO_RESET',
    'RACE_OPTIONS_INVALID', 'LEGACY_DRAWN', 'OPTIONS_LOCKED', 'WRONG_PIN', 'RATE_LIMITED', 'NEED_RACERS', 'NETWORK'];

  it('every known code translates in all three languages', () => {
    for (const code of codes) {
      for (const lang of ['en', 'vi', 'ko'] as const) {
        expect(translateErrorCode(lang, code, 2), `${code} ${lang}`).toBeTruthy();
      }
    }
  });

  it('an unknown code returns null, so the English message is used', () => {
    expect(translateErrorCode('vi', 'SOMETHING_NEW')).toBeNull();
    expect(errorKey('SOMETHING_NEW')).toBeNull();
    expect(errorText(new ApiError(409, 'Some new English message', 'SOMETHING_NEW'), 'vi')).toBe('Some new English message');
  });

  it('a known code is translated; an error without a code keeps its message; other errors get the generic text', () => {
    expect(errorText(new ApiError(409, 'This round has changed. Reload the page.', 'ROUND_CHANGED'), 'ko')).toBe(ko.errRoundChanged);
    expect(errorText(new ApiError(400, 'Price must be a whole VND amount'), 'vi')).toBe('Price must be a whole VND amount');
    expect(errorText(new Error('boom'), 'en')).toBe(en.errGeneric);
  });

  it('waiting for people uses the right plural form', () => {
    expect(translateErrorCode('en', 'WAITING_PEOPLE', 1)).toBe('Waiting for 1 more person');
    expect(translateErrorCode('en', 'WAITING_PEOPLE', 3)).toBe('Waiting for 3 more people');
  });
});
