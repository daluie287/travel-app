import { useEffect, useState, useSyncExternalStore } from 'react'
import type { DestinationIndexEntry, DestinationPack, TripLength } from '../types/destination'
import { TRIP_LENGTHS } from '../types/destination'
import { offlineStore } from '../lib/pwa'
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
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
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

export function SentenceHeader({
  destinations,
  pack,
  days,
  onChangeSlug,
  onChangeDays,
  summary,
}: {
  destinations: DestinationIndexEntry[]
  pack: DestinationPack
  days: TripLength
  onChangeSlug: (slug: string) => void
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

  const destOptions = destinations.map((d) => ({ value: d.slug, label: d.name }))
  const dayOptions = TRIP_LENGTHS.map((n) => ({ value: n, label: `${n} days${n === pack.recommendedDays ? ' (recommended)' : ''}` }))

  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-line/70 bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/85">
      <div className="mx-auto max-w-6xl px-4 lg:px-8">
        {compact ? (
          <div className="flex min-h-12 items-center justify-between gap-3 py-2">
            <div className="font-display flex min-w-0 items-baseline gap-1.5 text-lg">
              <span className="min-w-0 truncate">
                <InlineSelect compact label="Destination" value={pack.slug} options={destOptions} onChange={onChangeSlug} render={pack.name} />
              </span>
              <span className="shrink-0 text-muted">·</span>
              <span className="shrink-0">
                <InlineSelect compact label="Trip length" value={days} options={dayOptions} onChange={onChangeDays} render={`${days} days`} />
              </span>
            </div>
            <span className="shrink-0">
              <OfflineBadge compact />
            </span>
          </div>
        ) : (
          <div className="pb-4 pt-5 lg:pb-6 lg:pt-10">
            <h1 className="font-display text-[2rem] leading-[1.15] tracking-tight text-ink sm:text-5xl lg:text-6xl">
              I'm looking to go to{' '}
              <InlineSelect label="Destination" value={pack.slug} options={destOptions} onChange={onChangeSlug} render={pack.name} />{' '}
              for <InlineSelect label="Trip length" value={days} options={dayOptions} onChange={onChangeDays} render={`${days} days`} />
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
