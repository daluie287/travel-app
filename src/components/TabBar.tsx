export type TabId = 'flights' | 'hotels' | 'map' | 'itinerary'

export const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'flights', label: 'Flights & Lounges', icon: '✈︎' },
  { id: 'hotels', label: 'Hotels', icon: '⌂' },
  { id: 'map', label: 'Map & Local', icon: '◎' },
  { id: 'itinerary', label: 'Itinerary', icon: '☰' },
]

/** Mobile: fixed bottom bar. Desktop (lg): rendered as a vertical side nav by App. */
export function TabBar({ active, onChange, variant }: { active: TabId; onChange: (t: TabId) => void; variant: 'bottom' | 'side' }) {
  if (variant === 'side') {
    return (
      <nav aria-label="Plan sections" className="sticky top-28 hidden w-52 shrink-0 self-start lg:block">
        <ul className="space-y-1">
          {TABS.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onChange(t.id)}
                aria-current={active === t.id ? 'page' : undefined}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] transition-colors ${
                  active === t.id ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-paper-2'
                }`}
              >
                <span aria-hidden className="w-5 text-center text-lg">
                  {t.icon}
                </span>
                {t.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    )
  }
  return (
    <nav
      aria-label="Plan sections"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => onChange(t.id)}
              aria-current={active === t.id ? 'page' : undefined}
              className={`flex min-h-16 w-full flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium leading-tight ${
                active === t.id ? 'text-accent' : 'text-muted'
              }`}
            >
              <span aria-hidden className="text-xl leading-none">
                {t.icon}
              </span>
              <span className="text-center">{t.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
