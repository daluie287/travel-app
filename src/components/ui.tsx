import type { ReactNode } from 'react'
import type { Lounge, RateQuote, Verifiable } from '../types/destination'
import { ACCESS_LABEL, verifiedLabel } from '../lib/labels'

export function VerifiedPill({ item, className = '' }: { item: Verifiable; className?: string }) {
  const ok = item.verified
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-wide ${
        ok ? 'border-ok/40 bg-ok/10 text-ok' : 'border-line bg-paper-2 text-muted'
      } ${className}`}
      title={item.sources?.length ? `Sources: ${item.sources.join(', ')}` : undefined}
    >
      <span aria-hidden>{ok ? '✓' : '◌'}</span>
      {verifiedLabel(item)}
    </span>
  )
}

export function Chip({
  active,
  onClick,
  children,
  small,
  title,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
  small?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={title}
      className={`shrink-0 rounded-full border transition-colors ${
        small ? 'min-h-9 px-3 text-[13px]' : 'min-h-11 px-4 text-sm'
      } ${active ? 'border-ink bg-ink text-paper' : 'border-line bg-card text-ink-2 hover:border-ink-2'}`}
    >
      {children}
    </button>
  )
}

export function ChipRow({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
      {children}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-card p-4 shadow-[0_1px_0_rgb(0_0_0/0.03)] ${className}`}>{children}</div>
}

export function SectionTitle({ children, kicker }: { children: ReactNode; kicker?: string }) {
  return (
    <div className="mb-3 mt-8 first:mt-0">
      {kicker && <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">{kicker}</div>}
      <h2 className="text-2xl leading-tight text-ink">{children}</h2>
    </div>
  )
}

export function Tag({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'accent' | 'ink' | 'green' }) {
  const cls = {
    plain: 'border-line text-ink-2',
    accent: 'border-accent/40 bg-accent-soft text-accent-ink',
    ink: 'border-ink bg-ink text-paper',
    green: 'border-ok/40 bg-ok/10 text-ok',
  }[tone]
  return <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${cls}`}>{children}</span>
}

/** Source links (host names) for an item: each one its own ≥44px tap target, wrapping on narrow screens. */
export function Sources({ urls }: { urls?: string[] }) {
  if (!urls?.length) return null
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] leading-snug text-muted">
      <span>Sources:</span>
      {urls.map((u) => {
        let host = u
        try {
          host = new URL(u).hostname.replace(/^www\./, '')
        } catch {
          /* keep the raw string */
        }
        return (
          <a
            key={u}
            href={u}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 min-w-11 items-center underline decoration-line underline-offset-2 [overflow-wrap:anywhere] hover:text-accent"
          >
            {host}
          </a>
        )
      })}
    </div>
  )
}

/** A quoted hotel rate. Unverified quotes show their note (fallback "Not rechecked"). Shared by the Hotels tab and airport guides. */
export function RateQuoteLine({ quote, className = '' }: { quote: RateQuote; className?: string }) {
  const caveat = quote.verified ? '' : quote.note?.trim() || 'Not rechecked'
  return (
    <p className={`text-sm text-ink-2 ${className}`}>
      <span className="font-semibold tabular-nums text-ink">{quote.amount}</span>
      <span className="text-muted"> · {quote.label}</span>
      {caveat && <span className="block text-xs leading-snug text-muted">{caveat}</span>}
    </p>
  )
}

/** A lounge: name and verification badge on one row, details full width below. */
export function LoungeRow({ l, showSources = false, children }: { l: Lounge; showSources?: boolean; children?: ReactNode }) {
  const fallback = l.accessBasis === 'centurion' || l.accessBasis === 'priority-pass'
  return (
    <li className="border-b border-line/70 py-3 last:border-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 font-medium leading-snug">{l.name}</div>
        <VerifiedPill item={l} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Tag tone="ink">{l.airport}</Tag>
        <Tag tone={fallback ? 'plain' : 'accent'}>{ACCESS_LABEL[l.accessBasis]}</Tag>
        {[l.terminal, l.location].filter(Boolean).join(' · ')}
      </div>
      {(l.accessNote || l.notes) && <p className="mt-1 text-sm leading-snug text-ink-2">{[l.accessNote, l.notes].filter(Boolean).join(' ')}</p>}
      {showSources && <Sources urls={l.sources} />}
      {children}
    </li>
  )
}
