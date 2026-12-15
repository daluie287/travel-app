import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Hotel, Place } from './types/destination'
import { destinations, getPack } from './lib/packs'
import { loadHomeBase, loadSelection, saveHomeBase, saveSelection, readJson, writeJson } from './lib/storage'
import {
  ANY_ORIGIN, airportGuidePackFor, effectiveOrigin, formatTripHash, hubsFromPacks, initialTrip, noVerifiedRoute, normalizeTrip, parseTripHash,
  swapTrip, withFrom, withTo, type Trip,
} from './lib/trip'
import { haversineKm } from './lib/geo'
import { SentenceHeader } from './components/SentenceHeader'
import { TabBar, type TabId } from './components/TabBar'
import { FlightsTab, carriersSummary, noRouteSummary } from './components/FlightsTab'
import { HotelsTab } from './components/HotelsTab'
import { MapTab } from './components/MapTab'
import { ItineraryTab } from './components/ItineraryTab'
import { DetailSheet } from './components/DetailSheet'

/** Places within this straight-line radius of the Home Base count as "nearby" in the summary strip. */
const NEARBY_KM = 2.5

/** Every destination is also an origin hub (its airport code). Stable for the life of the bundle. */
const hubs = hubsFromPacks(destinations, getPack)

function isTab(v: unknown): v is TabId {
  return v === 'flights' || v === 'hotels' || v === 'map' || v === 'itinerary'
}

export default function App() {
  if (destinations.length === 0) {
    return (
      <main className="mx-auto max-w-xl p-8">
        <h1 className="font-display text-2xl">No destinations available</h1>
        <p className="mt-2 text-ink-2">This build contains no destination packs. Add one to destinations/ and rebuild.</p>
      </main>
    )
  }
  return <Atlas />
}

function Atlas() {
  const [sel, setSel] = useState<Trip>(() => initialTrip(hubs, parseTripHash(hubs, window.location.hash), loadSelection()))
  const pack = getPack(sel.to)!
  const origin = effectiveOrigin(pack, sel.from)
  // Paris pairs other than CDG → HKG have no route: say so rather than substituting another origin's routes.
  const noRoute = noVerifiedRoute(pack, sel.from)
  const guidePack = airportGuidePackFor(hubs, sel, getPack)
  const [tab, setTabState] = useState<TabId>(() => {
    const t = readJson<unknown>('tab', 'flights')
    return isTab(t) ? t : 'flights'
  })
  const [homeBases, setHomeBases] = useState<Record<string, string>>({})
  const [detailId, setDetailId] = useState<string | null>(null)

  // Persist selection + reflect in URL hash.
  useEffect(() => {
    saveSelection(sel)
    const h = formatTripHash(sel)
    if (window.location.hash !== h) window.history.replaceState(null, '', h)
    document.title = `${sel.from === ANY_ORIGIN ? '' : sel.from + ' → '}${pack.name} · ${sel.days} days — Travel Atlas`
  }, [sel, pack.name])

  useEffect(() => {
    const onHash = () => {
      const h = parseTripHash(hubs, window.location.hash)
      setSel((cur) => {
        const next = normalizeTrip(hubs, { from: h.from ?? cur.from, to: h.to ?? cur.to, days: h.days ?? cur.days })
        return next.from === cur.from && next.to === cur.to && next.days === cur.days ? cur : next
      })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const setTab = useCallback((t: TabId) => {
    setTabState(t)
    writeJson('tab', t)
    window.scrollTo({ top: 0 })
  }, [])

  const homeBaseId = useMemo(() => {
    const chosen = homeBases[pack.slug] ?? loadHomeBase(pack.slug)
    return chosen && pack.hotels.some((h) => h.id === chosen) ? chosen : pack.defaultHomeBaseId
  }, [homeBases, pack])
  const homeBase = pack.hotels.find((h) => h.id === homeBaseId)!

  const setHomeBase = (id: string) => {
    saveHomeBase(pack.slug, id)
    setHomeBases((m) => ({ ...m, [pack.slug]: id }))
  }

  const nearbyCount = pack.places.filter((p) => haversineKm(homeBase, p) <= NEARBY_KM).length
  const summary = [
    noRoute ? noRouteSummary(pack, sel.from) : carriersSummary(pack, origin),
    `Stay ${homeBase.name} (Home Base)`,
    `${nearbyCount} pick${nearbyCount === 1 ? '' : 's'} nearby`,
  ]

  const closeDetail = useCallback(() => setDetailId(null), [])

  const detail: Place | Hotel | undefined = detailId
    ? (pack.places.find((p) => p.id === detailId) ?? pack.hotels.find((h) => h.id === detailId))
    : undefined

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        onClick={(e) => {
          // Keep the shareable #/from/to/days hash: focus main without navigating.
          e.preventDefault()
          const m = document.getElementById('main')
          m?.focus()
          m?.scrollIntoView()
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-ink focus:px-3 focus:py-2 focus:text-paper">
        Skip to plan
      </a>
      <SentenceHeader
        hubs={hubs}
        pack={pack}
        trip={sel}
        onChangeFrom={(from) => setSel((cur) => withFrom(hubs, cur, from))}
        onChangeTo={(to) => setSel((cur) => withTo(hubs, cur, to))}
        onSwap={() => setSel((cur) => swapTrip(hubs, cur))}
        onChangeDays={(days) => setSel((cur) => ({ ...cur, days }))}
        summary={summary}
      />
      <div className="mx-auto flex max-w-6xl gap-8 px-4 pt-5 lg:px-8 lg:pt-8">
        <TabBar variant="side" active={tab} onChange={setTab} />
        <main id="main" tabIndex={-1} className="bottom-safe-nav min-w-0 flex-1 lg:pb-16">
          {/* Destination-dependent tabs are keyed by slug so their local state resets on pack change. */}
          {tab === 'flights' && <FlightsTab key={pack.slug} pack={pack} origin={origin} requestedOrigin={sel.from} noRoute={noRoute} guidePack={guidePack} />}
          {tab === 'hotels' && <HotelsTab key={pack.slug} pack={pack} homeBaseId={homeBaseId} onSetHomeBase={setHomeBase} onOpen={setDetailId} />}
          {tab === 'map' && <MapTab key={pack.slug} pack={pack} homeBase={homeBase} onOpen={setDetailId} selectedId={detailId} />}
          {tab === 'itinerary' && <ItineraryTab key={`${pack.slug}:${sel.days}`} pack={pack} days={sel.days} homeBase={homeBase} onOpen={setDetailId} onGoToMap={() => setTab('map')} />}
          <footer className="mt-12 border-t border-line pt-4 text-xs leading-relaxed text-muted">
            {pack.name} pack · {pack.verified ? 'verified' : 'draft data — verify before relying on it'}. Loyalty benefits are summarised
            generally; always check current program terms.
          </footer>
        </main>
      </div>
      <TabBar variant="bottom" active={tab} onChange={setTab} />
      {detail && <DetailSheet pack={pack} item={detail} homeBase={homeBase} onClose={closeDetail} />}
    </div>
  )
}
