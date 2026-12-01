import { useLang } from '../i18n/react';

/** Floating frosted pill bar on phones: jumps to each section (plain anchors, same page). Sits above the iPhone home-indicator area. */
const ITEMS = [
  { id: 'section-race', key: 'navRace' },
  { id: 'section-board', key: 'navBoard' },
  { id: 'section-receipt', key: 'navReceipt' },
  { id: 'menu', key: 'navMenu' },
] as const;

export default function SectionNav() {
  const { t } = useLang();
  return (
    <nav
      aria-label={t('jumpToSection')}
      className="glass-bar fixed left-1/2 z-30 flex max-w-[calc(100vw-24px)] -translate-x-1/2 gap-1 rounded-full p-1.5 md:hidden"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
    >
      {ITEMS.map((it) => (
        <a
          key={it.id}
          href={`#${it.id}`}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-3 text-[14px] font-semibold text-[#15283D] hover:bg-white/80 active:bg-[#D9EAF7]"
        >
          {t(it.key)}
        </a>
      ))}
    </nav>
  );
}
