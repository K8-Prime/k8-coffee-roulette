/** Floating pill bar on phones: jumps to each section (plain anchors, same page). Sits above the iPhone home-indicator area. */
const ITEMS = [
  { id: 'section-order', label: 'Order' },
  { id: 'section-race', label: 'Race' },
  { id: 'section-receipt', label: 'Receipt' },
  { id: 'section-board', label: 'Board' },
] as const;

export default function SectionNav() {
  return (
    <nav
      aria-label="Jump to section"
      className="glass fixed left-1/2 z-30 flex max-w-[calc(100vw-24px)] -translate-x-1/2 gap-1 rounded-full p-1.5 md:hidden"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
    >
      {ITEMS.map((it) => (
        <a
          key={it.id}
          href={`#${it.id}`}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-3 text-sm font-semibold text-[#262329] hover:bg-[#f4f3f6] active:bg-[#fdd4d2]"
        >
          {it.label}
        </a>
      ))}
    </nav>
  );
}
