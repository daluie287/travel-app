import type { ReactNode } from 'react'
import type { Verifiable } from '../types/destination'
import { verifiedLabel } from '../lib/labels'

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
