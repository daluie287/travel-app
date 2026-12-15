import type { AirportGuide as Guide, DestinationPack, GuideItem, GuideSection, Hotel, LeaveBy } from '../types/destination'
import { PROGRAM_LABEL } from '../lib/labels'
import { Card, LoungeRow, RateQuoteLine, SectionTitle, Sources, Tag, VerifiedPill } from './ui'

const sectionId = (kind: string) => `guide-${kind}`

function Unconfirmed({ note }: { note?: string }) {
  if (!note) return null
  return (
    <p className="mt-1 text-xs leading-snug text-muted">
      <span className="font-semibold text-ink-2">Unconfirmed:</span> {note}
    </p>
  )
}

function ItemRow({ it }: { it: GuideItem }) {
  return (
    <li className="border-b border-line/70 py-3 first:pt-0 last:border-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <h4 className="font-medium leading-snug">{it.title}</h4>
        <VerifiedPill item={it} />
      </div>
      <p className="mt-1 text-sm leading-relaxed text-ink-2">{it.body}</p>
      {!it.verified && <Unconfirmed note={it.note} />}
      <Sources urls={it.sources} />
    </li>
  )
}

function HotelRow({ h, area }: { h: Hotel; area: string }) {
  const q = h.rateQuote
  return (
    <li className="border-b border-line/70 py-3 first:pt-0 last:border-0">
      <div className="flex items-start justify-between gap-3">
        <h4 className="font-medium leading-snug">{h.name}</h4>
        <VerifiedPill item={h} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Tag tone={h.program === 'ihg-diamond-ambassador' ? 'ink' : 'plain'}>{PROGRAM_LABEL[h.program]}</Tag>
        {area}
      </div>
      {q && <RateQuoteLine quote={q} className="mt-1.5" />}
      {h.notes && <p className="mt-1 text-sm leading-relaxed text-ink-2">{h.notes}</p>}
      <Sources urls={h.sources} />
    </li>
  )
}

function LeaveByTable({ lb }: { lb: LeaveBy }) {
  return (
    <section id={sectionId('leave-by')} className="mt-6 scroll-mt-24">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-xl leading-tight">{lb.title}</h3>
          <span className="shrink-0 rounded-full border border-warn/50 bg-warn/10 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-warn">ESTIMATE</span>
        </div>
        <p className="mt-1 text-sm text-muted">{lb.flight}</p>
        {/* Below 400px the rows stack; from 400px up they form a table. */}
        <ul className="mt-3 text-sm min-[400px]:hidden">
          {lb.rows.map((r) => (
            <li key={r.mode} className="border-b border-line/70 py-2 last:border-0">
              <div className="font-medium leading-snug">{r.mode}</div>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                <dt className="text-[11px] uppercase tracking-wider text-muted">Leave by</dt>
                <dd className="font-semibold tabular-nums">{r.leaveBy}</dd>
                <dt className="text-[11px] uppercase tracking-wider text-muted">At T2A</dt>
                <dd className="tabular-nums text-ink-2">{r.arriveBy ?? '—'}</dd>
              </dl>
              <div className="mt-1 text-xs leading-snug text-muted">{r.basis}</div>
            </li>
          ))}
        </ul>
        <table className="mt-3 hidden w-full text-left text-sm min-[400px]:table">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
              <th className="py-1.5 pr-2 font-semibold">How</th>
              <th className="py-1.5 pr-2 font-semibold">Leave by</th>
              <th className="py-1.5 font-semibold">At T2A</th>
            </tr>
          </thead>
          <tbody>
            {lb.rows.map((r) => (
              <tr key={r.mode} className="border-b border-line/70 align-top last:border-0">
                <td className="py-2 pr-2">
                  <div className="font-medium leading-snug">{r.mode}</div>
                  <div className="mt-0.5 text-xs leading-snug text-muted">{r.basis}</div>
                </td>
                <td className="whitespace-nowrap py-2 pr-2 font-semibold tabular-nums">{r.leaveBy}</td>
                <td className="whitespace-nowrap py-2 tabular-nums text-ink-2">{r.arriveBy ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Inputs</div>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs leading-snug text-ink-2">
          {lb.inputs.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        {lb.note && <p className="mt-2 text-xs leading-snug text-muted">{lb.note}</p>}
      </Card>
    </section>
  )
}

function SectionView({ section, pack, personal }: { section: GuideSection; pack: DestinationPack; personal: boolean }) {
  const guide = pack.airportGuide!
  const area = new Map(pack.map.neighbourhoods.map((n) => [n.id, n.name]))
  const lounges = section.kind === 'lounges' ? (guide.lounges ?? []) : []
  const hotels = section.kind === 'hotels' ? pack.hotels : []
  const visible = section.items.filter((it) => personal || !it.flightSpecific)
  // Items tied to a lounge (e.g. unverified status eligibility) render directly below that lounge.
  const byLounge = (id: string) => visible.filter((it) => it.loungeId === id)
  const items = visible.filter((it) => !it.loungeId || !lounges.some((l) => l.id === it.loungeId))
  return (
    <section id={sectionId(section.kind)} className="mt-6 scroll-mt-24">
      <h3 className="mb-2 font-display text-xl leading-tight">{section.title}</h3>
      <Card>
        {lounges.length > 0 && (
          <ul className={items.length ? 'mb-3 border-b border-line pb-1' : ''}>
            {lounges.map((l) => (
              <LoungeRow key={l.id} l={l} showSources>
                {byLounge(l.id).length > 0 && (
                  <ul className="mt-2 rounded-xl border border-line/70 bg-paper px-3 pt-3 pb-1">
                    {byLounge(l.id).map((it) => (
                      <ItemRow key={it.id} it={it} />
                    ))}
                  </ul>
                )}
              </LoungeRow>
            ))}
          </ul>
        )}
        {hotels.length > 0 && (
          <ul className={items.length ? 'mb-3 border-b border-line pb-1' : ''}>
            {hotels.map((h) => (
              <HotelRow key={h.id} h={h} area={area.get(h.neighbourhoodId) ?? ''} />
            ))}
          </ul>
        )}
        {items.length > 0 && (
          <ul>
            {items.map((it) => (
              <ItemRow key={it.id} it={it} />
            ))}
          </ul>
        )}
      </Card>
    </section>
  )
}

/** True when the trip is the guide's own flight pair (e.g. CDG → HKG for CX260). */
export function isPersonalFlightPair(guide: Guide, origin: string, destinationAirport: string): boolean {
  const pf = guide.personalFlight
  return !!pf && pf.from === origin && pf.to === destinationAirport
}

/** Departure-airport guide (e.g. Paris CDG): corrections, check-in, leave-by estimate, lounges, transport, layout, security, hotels. */
export function AirportGuide({ pack, origin, destinationAirport }: { pack: DestinationPack; origin: string; destinationAirport: string }) {
  const guide = pack.airportGuide
  if (!guide) return null
  // Flight-specific items and the leave-by table only for the guide's own pair; every other pair gets the reference intro.
  const personal = isPersonalFlightPair(guide, origin, destinationAirport)
  const leaveBy = personal ? guide.leaveBy : undefined
  const jumps = guide.sections.flatMap((s) => [
    { id: sectionId(s.kind), label: s.title.split(' (')[0] },
    ...(s.kind === 'check-in' && leaveBy ? [{ id: sectionId('leave-by'), label: 'Leave-by' }] : []),
  ])
  return (
    <section aria-label={guide.title} className="mt-5">
      <SectionTitle kicker={`Departing ${guide.airport}`}>{guide.title}</SectionTitle>
      {!personal && guide.personalFlight && (
        <p className="mb-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm font-medium leading-relaxed text-ink">
          {guide.personalFlight.referenceIntro}
        </p>
      )}
      <p className="text-sm leading-relaxed text-ink-2">{guide.summary}</p>

      {guide.corrections?.length ? (
        <Card className="mt-4 border-warn/50 bg-warn/5">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-warn">Corrections · read first</h3>
          <ul className="mt-2">
            {guide.corrections.map((it) => (
              <ItemRow key={it.id} it={it} />
            ))}
          </ul>
        </Card>
      ) : null}

      <nav aria-label="Airport guide sections" className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
        {jumps.map((j) => (
          <button
            key={j.id}
            type="button"
            onClick={() => document.getElementById(j.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="min-h-11 shrink-0 rounded-full border border-line bg-card px-3 text-[13px] text-ink-2 hover:border-ink-2"
          >
            {j.label}
          </button>
        ))}
      </nav>

      {guide.sections.map((s) => (
        <div key={s.id}>
          <SectionView section={s} pack={pack} personal={personal} />
          {s.kind === 'check-in' && leaveBy && <LeaveByTable lb={leaveBy} />}
        </div>
      ))}
    </section>
  )
}
