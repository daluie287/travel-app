import { lazy, Suspense, useMemo, useState, useSyncExternalStore } from 'react'
import type { DestinationPack, Hotel, PlaceCategory } from '../types/destination'
import { PLACE_CATEGORIES } from '../types/destination'
import { EMPTY_FILTER, RESTAURANT_SUBTAGS, filterPlaces, hasCleanEating, sanitizeFilter, sortByDistance, toggle, type PlaceFilter } from '../lib/filters'
import { formatDistance, formatWalk, walkMinutes } from '../lib/geo'
import { CATEGORY_COLOR, CATEGORY_LABEL, CATEGORY_SINGULAR, TAG_LABEL } from '../lib/labels'
import { offlineStore } from '../lib/pwa'
import { readJson, writeJson } from '../lib/storage'
import { SchematicMap } from './SchematicMap'
import { Chip, ChipRow, VerifiedPill } from './ui'

const LiveMap = lazy(() => import('./LiveMap'))

type Mode = 'live' | 'offline'

export function MapTab({
  pack,
  homeBase,
  onOpen,
  selectedId,
}: {
  pack: DestinationPack
  homeBase: Hotel
  onOpen: (id: string) => void
  selectedId: string | null
}) {
  const [filter, setFilterState] = useState<PlaceFilter>(() => sanitizeFilter(readJson<unknown>('map-filter', EMPTY_FILTER)))
  const setFilter = (f: PlaceFilter) => {
    setFilterState(f)
    writeJson('map-filter', f)
  }
  const [mode, setMode] = useState<Mode>('live')
  const [tilesFailed, setTilesFailed] = useState(false)
  const { online } = useSyncExternalStore(offlineStore.subscribe, offlineStore.get, offlineStore.get)

  const showSchematic = mode === 'offline' || !online || tilesFailed
  const autoReason = mode === 'live' && showSchematic ? (!online ? 'You are offline' : 'Map tiles could not load') : null

  const nbName = useMemo(() => new Map(pack.map.neighbourhoods.map((n) => [n.id, n.name])), [pack])
  const sorted = useMemo(() => sortByDistance(filterPlaces(pack.places, filter), homeBase), [pack, filter, homeBase])

  const showRestaurantSub = filter.categories.length === 0 || filter.categories.includes('restaurant')
  const setCategory = (c: PlaceCategory | null) =>
    setFilter({ ...filter, categories: c === null ? [] : toggle(filter.categories, c) })

  return (
    <div>
      <div className="space-y-2">
        <ChipRow label="Category">
          <Chip active={filter.categories.length === 0} onClick={() => setCategory(null)}>
            All
          </Chip>
          {PLACE_CATEGORIES.map((c) => (
            <Chip key={c} active={filter.categories.includes(c)} onClick={() => setCategory(c)}>
              <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: CATEGORY_COLOR[c] }} />
              {CATEGORY_LABEL[c]}
            </Chip>
          ))}
        </ChipRow>
        {showRestaurantSub && (
          <ChipRow label="Restaurant filters">
            {RESTAURANT_SUBTAGS.map((t) => (
              <Chip key={t} small active={filter.restaurantTags.includes(t)} onClick={() => setFilter({ ...filter, restaurantTags: toggle(filter.restaurantTags, t) })}>
                {TAG_LABEL[t]}
              </Chip>
            ))}
            <Chip small active={filter.cleanEating} onClick={() => setFilter({ ...filter, cleanEating: !filter.cleanEating })} title="Only restaurants with clean-eating picks; highlights them in green">
              🌿 Clean eating
            </Chip>
          </ChipRow>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <div role="group" aria-label="Map type" className="inline-flex rounded-xl border border-line bg-card p-1 text-sm">
          {(['live', 'offline'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m)
                if (m === 'live') setTilesFailed(false)
              }}
              className={`min-h-9 whitespace-nowrap rounded-lg px-3 ${mode === m ? 'bg-ink text-paper' : 'text-ink-2'}`}
            >
              {m === 'live' ? 'Live map' : 'Offline map'}
            </button>
          ))}
        </div>
        {autoReason && <span className="text-xs text-warn">{autoReason} — showing offline map</span>}
      </div>

      <div className="mt-3 aspect-[25/18] max-h-[62vh] w-full overflow-hidden rounded-2xl border border-line lg:aspect-[16/10]">
        {showSchematic ? (
          <SchematicMap pack={pack} places={sorted} homeBase={homeBase} selectedId={selectedId} highlightClean={filter.cleanEating} onSelect={onOpen} />
        ) : (
          <Suspense fallback={<div className="grid h-full place-items-center text-sm text-muted">Loading map…</div>}>
            <LiveMap
              places={sorted}
              homeBase={homeBase}
              center={pack.map.center}
              zoom={pack.map.zoom}
              selectedId={selectedId}
              highlightClean={filter.cleanEating}
              onSelect={onOpen}
              onTilesFailed={() => setTilesFailed(true)}
            />
          </Suspense>
        )}
      </div>

      <h2 className="mb-2 mt-6 font-display text-xl">
        {sorted.length} place{sorted.length === 1 ? '' : 's'} <span className="text-muted">by distance from {homeBase.name}</span>
      </h2>
      {sorted.length === 0 && (
        <p className="text-sm text-muted">
          {pack.places.length === 0
            ? `No local picks in the ${pack.name} pack${pack.airportGuide ? ' (airport-focused; hotels are on the Hotels tab)' : ''}.`
            : 'Nothing matches these filters.'}
        </p>
      )}
      <ul className="divide-y divide-line/70 overflow-hidden rounded-2xl border border-line bg-card lg:grid lg:grid-cols-2 lg:divide-y-0">
        {sorted.map(({ item: p, km }) => (
          <li key={p.id} className="lg:border-b lg:border-line/70 lg:odd:border-r">
            <button type="button" onClick={() => onOpen(p.id)} className={`flex min-h-16 w-full items-start gap-3 px-4 py-3 text-left hover:bg-paper ${p.id === selectedId ? 'bg-accent-soft/60' : ''}`}>
              <span aria-hidden className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CATEGORY_COLOR[p.category] }} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium">{p.name}</span>
                  <span className="shrink-0 text-sm tabular-nums text-ink-2">{formatDistance(km)}</span>
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <span>{CATEGORY_SINGULAR[p.category]}</span>
                  <span>· {nbName.get(p.neighbourhoodId)}</span>
                  <span>· {formatWalk(walkMinutes(km))}</span>
                  {filter.cleanEating && hasCleanEating(p) && <span className="text-ok">🌿 clean picks</span>}
                  {!p.verified && <VerifiedPill item={p} className="scale-90" />}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
