import { useEffect, useRef } from 'react'
import type { DestinationPack, Hotel, Place } from '../types/destination'
import { distanceIsMeaningful, formatDistance, formatWalk, haversineKm, mapsLinkFor, walkMinutes } from '../lib/geo'
import { CATEGORY_COLOR, CATEGORY_SINGULAR, PROGRAM_LABEL, TAG_LABEL, priceLabel } from '../lib/labels'
import { Tag, VerifiedPill } from './ui'

function isPlace(x: Place | Hotel): x is Place {
  return 'category' in x
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-1 text-[15px] leading-relaxed text-ink-2">{children}</div>
    </div>
  )
}

export function DetailSheet({ pack, item, homeBase, onClose }: { pack: DestinationPack; item: Place | Hotel; homeBase: Hotel; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  const nb = pack.map.neighbourhoods.find((n) => n.id === item.neighbourhoodId)
  const isHome = item.id === homeBase.id
  const km = haversineKm(homeBase, item)
  const place = isPlace(item) ? item : undefined
  const hotel = isPlace(item) ? undefined : item
  const showDistance = distanceIsMeaningful(homeBase, item)
  const mapsHref = mapsLinkFor(item)

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <button type="button" aria-label="Close details" className="absolute inset-0 h-full w-full bg-ink/30" onClick={onClose} />
      <div className="pb-safe absolute inset-x-0 bottom-0 mx-auto max-h-[85dvh] max-w-2xl overflow-y-auto rounded-t-3xl border border-line bg-card shadow-2xl lg:bottom-6 lg:rounded-3xl">
        <div className="sticky top-0 flex justify-center bg-card pt-2">
          <span aria-hidden className="h-1.5 w-10 rounded-full bg-line" />
        </div>
        <div className="px-5 pb-6 pt-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {place && (
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: CATEGORY_COLOR[place.category] }} />
                    {CATEGORY_SINGULAR[place.category]}
                  </span>
                )}
                {hotel && <span>{PROGRAM_LABEL[hotel.program]}</span>}
                {nb && <span>· {nb.name}</span>}
                {item.priceLevel ? <span>· {priceLabel(item.priceLevel)}</span> : null}
              </div>
              <h2 id="sheet-title" className="mt-1 text-2xl leading-tight">
                {item.name}
              </h2>
            </div>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line text-lg">
              ✕
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <VerifiedPill item={item} />
            {place?.tags.map((t) => (
              <Tag key={t} tone={t === 'michelin-1star' || t === 'new-michelin' ? 'accent' : 'plain'}>
                {TAG_LABEL[t]}
              </Tag>
            ))}
            {hotel?.corporateRateCheck && <Tag tone="accent">{hotel.corporateRateCheck} corporate rate check</Tag>}
          </div>

          <div className="mt-4 rounded-xl bg-paper px-4 py-3 text-sm">
            {isHome ? (
              <span className="font-medium">This is your Home Base.</span>
            ) : !showDistance ? (
              <span className="text-ink-2">Map position is approximate, so no distance or walking time is shown.</span>
            ) : (
              <>
                <span className="font-medium tabular-nums">{formatDistance(km)}</span> straight-line from {homeBase.name}
                <span className="text-muted"> · </span>
                <span className="tabular-nums">{formatWalk(walkMinutes(km))}</span>
              </>
            )}
          </div>

          {place && <Field label="About">{place.description}</Field>}
          {hotel?.notes && <Field label="Notes">{hotel.notes}</Field>}
          {place?.hours && <Field label="Hours">{place.hours}</Field>}
          {place?.cleanEating && (
            <Field label="🌿 Clean-eating picks">
              <ul className="list-disc pl-5">
                {place.cleanEating.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </Field>
          )}
          {place?.sommelierNotes && <Field label="Sommelier notes">{place.sommelierNotes}</Field>}
          {place?.loyaltyNotes && <Field label="Loyalty notes">{place.loyaltyNotes}</Field>}
          {hotel?.diamondPerks?.length ? (
            <Field label="Diamond Ambassador perks">
              <ul className="list-disc pl-5">
                {hotel.diamondPerks.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </Field>
          ) : null}
          {hotel?.amexBenefits?.length ? (
            <Field label={hotel.program === 'amex-thc' ? 'The Hotel Collection benefits' : 'FHR benefits'}>
              <ul className="list-disc pl-5">
                {hotel.amexBenefits.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </Field>
          ) : null}
          {item.sources?.length ? (
            <Field label="Sources">
              <ul className="space-y-1 break-all text-sm">
                {item.sources.map((s) => (
                  <li key={s}>
                    <a className="underline" href={s} target="_blank" rel="noreferrer">
                      {s}
                    </a>
                  </li>
                ))}
              </ul>
            </Field>
          ) : null}

          {mapsHref && (
            <a
              href={mapsHref}
              target="_blank"
              rel="noreferrer"
              className="mt-6 flex min-h-12 items-center justify-center rounded-xl bg-ink px-4 text-[15px] font-medium text-paper"
            >
              {item.googleMapsQuery ? 'Search in Google Maps ↗' : 'Open in Google Maps ↗'}
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
