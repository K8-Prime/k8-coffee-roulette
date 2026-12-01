import { LANGS, type Lang } from '../i18n';
import { useLang } from '../i18n/react';

const LABEL: Record<Lang, string> = { en: 'EN', vi: 'VI', ko: 'KO' };

/** "EN | VI | KO" glass pill. The active one is deep navy. The choice is remembered on this device. */
export default function LanguageSwitch() {
  const { lang, setLang, t } = useLang();
  return (
    <div role="group" aria-label={t('languageLabel')} className="glass-bar inline-flex gap-1 rounded-full p-1">
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={lang === code}
          lang={code}
          onClick={() => setLang(code)}
          className={`min-h-[44px] min-w-[44px] rounded-full px-3 text-[14px] font-bold transition-colors ${
            lang === code ? 'bg-[#15283D] text-white' : 'text-[#22344A] hover:bg-white/80'
          }`}
        >
          {LABEL[code]}
        </button>
      ))}
    </div>
  );
}
