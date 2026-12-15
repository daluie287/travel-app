import { useEffect, useState, useSyncExternalStore } from 'react'
import type { DestinationPack, TripLength } from '../types/destination'
import { TRIP_LENGTHS } from '../types/destination'
import { offlineStore } from '../lib/pwa'
import { ANY_ORIGIN, type Hub, type Trip } from '../lib/trip'
import { dayOptionLabel } from '../lib/labels'
import { VerifiedPill } from './ui'

function InlineSelect<T extends string | number>({
  value,
  options,
  onChange,
  label,
  render,
  compact,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
  render: string
  compact?: boolean
}) {
  return (
    <label className="relative inline-block cursor-pointer whitespace-nowrap rounded focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
      <span
        className={`text-accent underline decoration-accent/50 underline-offset-[0.18em] ${compact ? 'decoration-1' : 'decoration-2'}`}
      >
        {render}
        <span aria-hidden className="ml-1 inline-block align-middle text-[0.55em] no-underline">▾</span>
      </span>
      <select
        aria-label={label}
        value={String(value)}
        onChange={(e) => {
          const raw = e.target.value
          const opt = options.find((o) => String(o.value) === raw)
          if (opt) onChange(opt.value)
        }}
        // Compact text is ~28px tall: stretch the invisible native select to a ≥ 44px touch target.
        className={`absolute cursor-pointer appearance-none opacity-0 ${compact ? '-inset-x-1 -inset-y-2' : 'inset-0 h-full w-full'}`}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function OfflineBadge({ compact = false }: { compact?: boolean }) {
  const s = useSyncExternalStore(offlineStore.subscribe, offlineStore.get, offlineStore.get)
  let cls = 'border-line bg-paper-2 text-muted'
  let dot = 'bg-muted'
  let text = 'Not cached yet'
  if (!s.online) {
    cls = s.cached ? 'border-ok/40 bg-ok/10 text-ok' : 'border-warn/50 bg-warn/10 text-warn'
    dot = s.cached ? 'bg-ok' : 'bg-warn'
    text = s.cached ? 'Offline · cached' : 'Offline · not cached'
  } else if (s.cached) {
    cls = 'border-ok/40 bg-ok/10 text-ok'
    dot = 'bg-ok'
    text = 'Offline ready'
  } else if (!s.swSupported || !import.meta.env.PROD) {
    text = import.meta.env.PROD ? 'Offline unavailable' : 'Offline off (dev)'
    cls = 'border-warn/50 bg-warn/10 text-warn'
    dot = 'bg-warn'
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`} role="status" title={text}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {compact ? <span className="sr-only sm:not-sr-only">{text}</span> : text}
    </span>
  )
}

/** Subtle ⇄ between From and To. Visual 32–36px, hit area padded to ≥ 44px. */
function SwapButton({ onSwap, compact }: { onSwap: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onSwap}
      aria-label="Swap From and To"
      title="Swap From and To"
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-paper-2/60 align-middle font-sans text-ink-2 transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:border-accent/50 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-95 ${
        compact ? 'h-8 w-8 text-[15px]' : 'mx-0.5 h-9 w-9 -translate-y-[0.08em] text-base sm:h-11 sm:w-11 sm:text-xl'
      }`}
    >
      <span aria-hidden>⇄</span>
    </button>
  )
}

export function SentenceHeader({
  hubs,
  pack,
  trip,
  onChangeFrom,
  onChangeTo,
  onSwap,
  onChangeDays,
  summary,
}: {
  hubs: Hub[]
  pack: DestinationPack
  trip: Trip
  onChangeFrom: (code: string) => void
  onChangeTo: (slug: string) => void
  onSwap: () => void
  onChangeDays: (d: TripLength) => void
  summary: string[]
}) {
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const onScroll = () => setCompact((c) => (c ? window.scrollY > 40 : window.scrollY > 120))
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const fromOptions = [
    ...hubs.map((h) => ({ value: h.code, label: `${h.name} (${h.code})` })),
    { value: ANY_ORIGIN, label: 'Any origin (all hubs)' },
  ]
  const toOptions = hubs.map((h) => ({ value: h.slug, label: `${h.name} (${h.code})` }))
  const dayOptions = TRIP_LENGTHS.map((n) => ({ value: n, label: dayOptionLabel(pack, n) }))
  const fromHub = hubs.find((h) => h.code === trip.from)
  const fromName = fromHub?.name ?? 'anywhere'
  const fromCode = fromHub?.code ?? 'Any'
  const toCode = pack.flights.destinationAirport

  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-line/70 bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/85">
      <div className="mx-auto max-w-6xl px-4 lg:px-8">
        {compact ? (
          <div className="flex min-h-12 items-center justify-between gap-2 py-2">
            <div className="font-display flex min-w-0 items-center gap-1.5 text-lg">
              <InlineSelect compact label="From" value={trip.from} options={fromOptions} onChange={onChangeFrom} render={fromCode} />
              <SwapButton compact onSwap={onSwap} />
              <InlineSelect compact label="To" value={trip.to} options={toOptions} onChange={onChangeTo} render={toCode} />
              <span className="shrink-0 text-muted">·</span>
              <InlineSelect compact label="Trip length" value={trip.days} options={dayOptions} onChange={onChangeDays} render={`${trip.days} days`} />
            </div>
            <span className="shrink-0">
              <OfflineBadge compact />
            </span>
          </div>
        ) : (
          <div className="pb-4 pt-5 lg:pb-6 lg:pt-10">
            <h1 className="font-display text-[1.75rem] leading-[1.3] tracking-tight text-ink [overflow-wrap:anywhere] min-[400px]:text-[2rem] sm:text-5xl sm:leading-[1.2] lg:text-6xl">
              Going from{' '}
              <InlineSelect label="From" value={trip.from} options={fromOptions} onChange={onChangeFrom} render={fromName} />{' '}
              <SwapButton onSwap={onSwap} /> to{' '}
              <InlineSelect label="To" value={trip.to} options={toOptions} onChange={onChangeTo} render={pack.name} />{' '}
              for <InlineSelect label="Trip length" value={trip.days} options={dayOptions} onChange={onChangeDays} render={`${trip.days} days`} />
            </h1>
            <p className="mt-3 text-[15px] leading-snug text-ink-2 lg:text-base">
              {summary.map((s, i) => (
                <span key={i}>
                  {i > 0 && <span className="text-muted"> · </span>}
                  {s}
                </span>
              ))}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <OfflineBadge />
              <VerifiedPill item={pack} />
            </div>
          </div>
        )}
      </div>
    </header>
  )
}
