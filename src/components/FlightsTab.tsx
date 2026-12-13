import type { DestinationPack, Lounge, Route } from '../types/destination'
import { ACCESS_LABEL, CABIN_LABEL } from '../lib/labels'
import { ANY_ORIGIN, activeOrigins } from '../lib/trip'
import { Card, SectionTitle, Tag, VerifiedPill } from './ui'

const ACCESS_ORDER = { first: 0, emerald: 1, business: 2, other: 3, centurion: 4, 'priority-pass': 5 } as const

function sortedRoutes(routes: Route[]) {
  return [...routes].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
}

/**
 * e.g. "Fly CX/QF from HKG to SIN": carriers of the top two routes for the effective origin.
 * With "Any origin": top carrier per origin, "from any hub".
 */
export function carriersSummary(pack: DestinationPack, origin: string): string {
  const origins = activeOrigins(pack, origin)
  const carriers: string[] = []
  for (const code of origins) {
    const routes = sortedRoutes(pack.flights.origins[code].routes).slice(0, origin === ANY_ORIGIN ? 1 : 2)
    for (const r of routes) for (const c of r.carriers) if (!carriers.includes(c)) carriers.push(c)
  }
  const from = origin === ANY_ORIGIN ? 'any hub' : origin
  return `Fly ${carriers.join('/') || 'oneworld'} from ${from} to ${pack.flights.destinationAirport}`
}

function RouteCard({ route }: { route: Route }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-display text-xl leading-tight">
            {route.path.join(' → ')}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-ink-2">
            {route.carriers.map((c) => (
              <Tag key={c} tone="ink">
                {c}
              </Tag>
            ))}
            <Tag tone="accent">{CABIN_LABEL[route.cabin]}</Tag>
            <span>{route.duration}</span>
            {route.frequency && <span className="text-muted">· {route.frequency}</span>}
          </div>
        </div>
        <VerifiedPill item={route} />
      </div>
      {route.flightNumbers?.length ? (
        <div className="mt-2 text-sm text-ink-2">
          <span className="text-muted">Flights </span>
          {route.flightNumbers.join(', ')}
        </div>
      ) : null}
      <dl className="mt-3 space-y-2 text-sm leading-snug">
        {route.awardNotes && (
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">Award notes</dt>
            <dd className="text-ink-2">{route.awardNotes}</dd>
          </div>
        )}
        {route.statusEarnNote && (
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">Status earn</dt>
            <dd className="text-ink-2">{route.statusEarnNote}</dd>
          </div>
        )}
        {route.notes && <dd className="text-ink-2">{route.notes}</dd>}
      </dl>
    </Card>
  )
}

function LoungeRow({ l }: { l: Lounge }) {
  const fallback = l.accessBasis === 'centurion' || l.accessBasis === 'priority-pass'
  return (
    <li className="flex items-start justify-between gap-3 border-b border-line/70 py-3 last:border-0">
      <div className="min-w-0">
        <div className="font-medium leading-snug">{l.name}</div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <Tag tone="ink">{l.airport}</Tag>
          <Tag tone={fallback ? 'plain' : 'accent'}>{ACCESS_LABEL[l.accessBasis]}</Tag>
          {[l.terminal, l.location].filter(Boolean).join(' · ')}
        </div>
        {(l.accessNote || l.notes) && <p className="mt-1 text-sm leading-snug text-ink-2">{[l.accessNote, l.notes].filter(Boolean).join(' ')}</p>}
      </div>
      <VerifiedPill item={l} />
    </li>
  )
}

function LoungeGroup({ title, lounges }: { title: string; lounges: Lounge[] }) {
  if (!lounges.length) return null
  const sorted = [...lounges].sort((a, b) => ACCESS_ORDER[a.accessBasis] - ACCESS_ORDER[b.accessBasis])
  return (
    <div className="mb-4">
      <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{title}</h3>
      <ul>
        {sorted.map((l) => (
          <LoungeRow key={l.id + title} l={l} />
        ))}
      </ul>
    </div>
  )
}

function uniqueById(ls: Lounge[]): Lounge[] {
  const seen = new Set<string>()
  return ls.filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)))
}

/**
 * `origin` is the effective origin from the trip sentence (one source of truth, see src/lib/trip.ts):
 * an IATA code the pack has, or ANY_ORIGIN for every origin.
 */
export function FlightsTab({ pack, origin, requestedOrigin }: { pack: DestinationPack; origin: string; requestedOrigin: string }) {
  const active = activeOrigins(pack, origin)
  const dest = pack.flights.destinationAirport

  const departure = uniqueById(active.flatMap((c) => pack.flights.origins[c].lounges.departure))
  const transit = uniqueById(active.flatMap((c) => pack.flights.origins[c].lounges.transit))
  const arrival = uniqueById([...pack.flights.arrivalLounges, ...active.flatMap((c) => pack.flights.origins[c].lounges.arrival)])
  const relevantAirports = new Set<string>([dest, ...active, ...active.flatMap((c) => pack.flights.origins[c].routes.flatMap((r) => r.path))])
  const fallback = pack.flights.amexFallback.filter((l) => relevantAirports.has(l.airport))

  return (
    <div>
      <p className="text-sm text-ink-2">
        <span className="font-display text-lg text-ink">
          {origin === ANY_ORIGIN ? `Every hub → ${dest}` : `${origin} → ${dest}`}
        </span>
        <span className="text-muted"> · change From / To in the sentence above</span>
      </p>
      {requestedOrigin !== origin && (
        <p className="mt-1 text-sm text-warn">
          No {requestedOrigin} routes in this pack yet; showing {origin === ANY_ORIGIN ? 'every origin' : `from ${origin}`}.
        </p>
      )}

      <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section>
          <SectionTitle kicker="oneworld Emerald">Best routes</SectionTitle>
          {active.map((c) => (
            <div key={c} className="mb-6">
              {active.length > 1 && <h3 className="mb-2 font-display text-lg text-ink-2">{pack.flights.origins[c].label}</h3>}
              <div className="space-y-3">
                {sortedRoutes(pack.flights.origins[c].routes).map((r) => (
                  <RouteCard key={r.id} route={r} />
                ))}
              </div>
            </div>
          ))}
          {pack.flights.notes && <p className="text-sm leading-relaxed text-muted">{pack.flights.notes}</p>}
        </section>

        <section>
          <SectionTitle kicker="Emerald first">Lounges</SectionTitle>
          <Card>
            <LoungeGroup title="Departure" lounges={departure} />
            <LoungeGroup title="Transit" lounges={transit} />
            <LoungeGroup title={`Arrival · ${dest} & return`} lounges={arrival} />
          </Card>
          {fallback.length > 0 && (
            <>
              <h3 className="mb-2 mt-6 flex items-center gap-2 font-display text-lg text-ink-2">
                Amex Platinum fallback
                <span className="rounded-full border border-line px-2 py-0.5 font-sans text-[11px] font-medium text-muted">Fallback only</span>
              </h3>
              <Card className="border-dashed bg-paper">
                <p className="mb-1 text-sm text-muted">Use only if oneworld lounges are full, closed, or you are flying a non-oneworld carrier.</p>
                <ul>
                  {fallback.map((l) => (
                    <LoungeRow key={l.id} l={l} />
                  ))}
                </ul>
              </Card>
            </>
          )}
        </section>
      </div>

      {pack.tips.length > 0 && (
        <section className="mt-8">
          <SectionTitle kicker="Before you go">Tips</SectionTitle>
          <div className="grid gap-3 md:grid-cols-2">
            {pack.tips.map((t) => (
              <Card key={t.id}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-lg leading-tight">{t.title}</h3>
                  <VerifiedPill item={t} />
                </div>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">{t.body}</p>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
