import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fill, formatDate, formatTime, loadLang, saveLang, translate, type Lang, type Params } from './index';
import type { Key } from './en';

interface LangValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Translate a UI string, filling {placeholders}. */
  t: (key: Key, params?: Params) => string;
  time: (iso: string) => string;
  date: (iso: string) => string;
}

const LangContext = createContext<LangValue | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(loadLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    saveLang(next);
    setLangState(next);
  }, []);

  const value = useMemo<LangValue>(
    () => ({
      lang,
      setLang,
      t: (key, params) => translate(lang, key, params),
      time: (iso) => formatTime(iso, lang),
      date: (iso) => formatDate(iso, lang),
    }),
    [lang, setLang],
  );

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): LangValue {
  const v = useContext(LangContext);
  if (!v) throw new Error('useLang must be used inside LangProvider');
  return v;
}

export { fill };
