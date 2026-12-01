import { ApiError } from './api';
import { translate, translateErrorCode, type Lang } from '../i18n';

/**
 * Text for an error in the current language. Known server codes are translated; unknown codes fall back
 * to the server's English message, so nothing breaks when the server adds a new code.
 */
export function errorText(e: unknown, lang: Lang): string {
  if (e instanceof ApiError) {
    if (e.code) {
      const translated = translateErrorCode(lang, e.code, e.count);
      if (translated) return translated;
    }
    return e.message;
  }
  return translate(lang, 'errGeneric');
}
