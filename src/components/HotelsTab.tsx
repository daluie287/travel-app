import { useMemo, useState } from 'react'
import type { DestinationPack, Hotel } from '../types/destination'
import { PROGRAM_LABEL, priceLabel } from '../lib/labels'
import { hotelsInNeighbourhoods, toggle } from '../lib/filters'
import { Card, Chip, ChipRow, SectionTitle, Tag, VerifiedPill } from './ui'

const PROGRAM_TONE: Record<Hotel['program'], string> = {
  'ihg-diamond-ambassador': 'border-ink bg-ink text-paper',
  'amex-fhr': 'border-accent bg-accent text-paper',
  'amex-thc': 'border-accent/50 bg-accent-soft text-accent-ink',
  independent: 'border-line bg-paper-2 text-ink-2',
  'other-chain': 'border-line bg-paper-2 text-ink-2',
}

function HotelCard({
  hotel,
  neighbourhood,
  isHome,
  onSetHome,
  onOpen,
}: {
  hotel: Hotel
  neighbourhood: string
  isHome: boolean
  onSetHome: () => void
  onOpen: () => void
}) {
  return (
    <Card className={isHome ? 'border-ink ring-1 ring-ink' : ''}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${PROGRAM_TONE[hotel.program]}`}>
          {PROGRAM_LABEL[hotel.program]}
        </span>
        {hotel.corporateRateCheck && (
          <span className="rounded-md border border-warn/50 bg-warn/10 px-2 py-0.5 text-[11px] font-medium text-warn">
            {hotel.corporateRateCheck} corporate rate check
          </span>
        )}
        {isHome && <Tag tone="green">Home Base</Tag>}
        <span className="ml-auto">
          <VerifiedPill item={hotel} />
        </span>
      </div>
      <button type="button" onClick={onOpen} className="mt-2 block text-left">
        <h3 className="font-display text-xl leading-tight hover:text-accent">{hotel.name}</h3>
      </button>
      <div className="mt-0.5 text-sm text-muted">
        {neighbourhood}
        {hotel.priceLevel ? ` · ${priceLabel(hotel.priceLevel)}` : ''}
        {hotel.address ? ` · ${hotel.address}` : ''}
      </div>
      {hotel.rateQuote && (
        <p className="mt-1 text-sm text-ink-2">
          <span className="font-semibold tabular-nums text-ink">{hotel.rateQuote.amount}</span>
          <span className="text-muted">
            {' '}
            · {hotel.rateQuote.label}
            {hotel.rateQuote.verified ? '' : ' · not rechecked'}
          </span>
        </p>
      )}
      {hotel.diamondPerks?.length ? (
        <div className="mt-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Diamond Ambassador perks</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink-2">
            {hotel.diamondPerks.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {hotel.amexBenefits?.length ? (
        <div className="mt-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {hotel.program === 'amex-thc' ? 'The Hotel Collection benefits' : 'FHR benefits'}
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink-2">
            {hotel.amexBenefits.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {hotel.notes && <p className="mt-3 text-sm leading-relaxed text-ink-2">{hotel.notes}</p>}
      <div className="mt-4">
        <button
          type="button"
          onClick={onSetHome}
          disabled={isHome}
          className={`min-h-11 w-full rounded-xl border px-4 text-sm font-medium sm:w-auto ${
            isHome ? 'cursor-default border-ok/40 bg-ok/10 text-ok' : 'border-ink bg-card text-ink hover:bg-ink hover:text-paper'
          }`}
        >
          {isHome ? '✓ Your Home Base' : 'Set as Home Base'}
        </button>
      </div>
    </Card>
  )
}

export function HotelsTab({
  pack,
  homeBaseId,
  onSetHomeBase,
  onOpen,
}: {
  pack: DestinationPack
  homeBaseId: string
  onSetHomeBase: (id: string) => void
  onOpen: (id: string) => void
}) {
  const [nbs, setNbs] = useState<string[]>([])
  const nbName = useMemo(() => new Map(pack.map.neighbourhoods.map((n) => [n.id, n.name])), [pack])
  const withHotels = pack.map.neighbourhoods.filter((n) => pack.hotels.some((h) => h.neighbourhoodId === n.id))
  const hotels = hotelsInNeighbourhoods(pack.hotels, nbs)
  // Home Base first, then group by neighbourhood order.
  const order = new Map(pack.map.neighbourhoods.map((n, i) => [n.id, i]))
  const sorted = [...hotels].sort(
    (a, b) => Number(b.id === homeBaseId) - Number(a.id === homeBaseId) || order.get(a.neighbourhoodId)! - order.get(b.neighbourhoodId)!,
  )

  return (
    <div>
      <SectionTitle kicker="IHG Diamond Ambassador · Amex Platinum">Where to stay</SectionTitle>
      <ChipRow label="Neighbourhood">
        <Chip active={nbs.length === 0} onClick={() => setNbs([])}>
          All
        </Chip>
        {withHotels.map((n) => (
          <Chip key={n.id} active={nbs.includes(n.id)} onClick={() => setNbs((cur) => toggle(cur, n.id))}>
            {n.name}
          </Chip>
        ))}
      </ChipRow>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {sorted.map((h) => (
          <HotelCard
            key={h.id}
            hotel={h}
            neighbourhood={nbName.get(h.neighbourhoodId) ?? ''}
            isHome={h.id === homeBaseId}
            onSetHome={() => onSetHomeBase(h.id)}
            onOpen={() => onOpen(h.id)}
          />
        ))}
      </div>
      <p className="mt-6 text-xs leading-relaxed text-muted">
        Diamond Ambassador and Amex benefits are summarised generally; upgrades, amenities and late checkout depend on program terms,
        rate type and availability.
      </p>
    </div>
  )
}
