import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { compileSchema, referentialErrors, validatePack } from '../scripts/validate-core.mjs'
import schema from '../destinations/schema.json'
import parisJson from '../destinations/paris.json'
import { destinations, getPack } from '../src/lib/packs'
import {
  ANY_ORIGIN, activeOrigins, airportGuidePackFor, effectiveOrigin, formatTripHash, hubsFromPacks, initialTrip, noVerifiedRoute,
  normalizeTrip, parseTripHash, swapTrip, withFrom, withTo, type Trip,
} from '../src/lib/trip'
import { FlightsTab, carriersSummary, noRouteSummary } from '../src/components/FlightsTab'
import { AirportGuide } from '../src/components/AirportGuide'
import { HotelsTab } from '../src/components/HotelsTab'
import { DetailSheet } from '../src/components/DetailSheet'
import { PROGRAM_LABEL, dayOptionLabel } from '../src/lib/labels'
import { distanceIsMeaningful, mapsLinkFor } from '../src/lib/geo'
import agentsMd from '../AGENTS.md?raw'
import readmeMd from '../README.md?raw'
import type { DestinationPack } from '../src/types/destination'

const validate = compileSchema(schema)
const paris = structuredClone(parisJson) as unknown as DestinationPack
const hubs = hubsFromPacks(destinations, getPack)
const pack = (slug: string) => getPack(slug)!
const t = (from: string, to: string, days: Trip['days'] = 7): Trip => ({ from, to, days })
const HUBS = { HKG: 'hong-kong', SIN: 'singapore', JFK: 'new-york', SFO: 'san-francisco', SYD: 'sydney' } as const

/** Every object in a JSON tree that carries a `verified` flag, with its path. */
function verifiables(node: unknown, path = '$'): { path: string; v: Record<string, unknown> }[] {
  if (Array.isArray(node)) return node.flatMap((x, i) => verifiables(x, `${path}[${i}]`))
  if (!node || typeof node !== 'object') return []
  const o = node as Record<string, unknown>
  const own = 'verified' in o ? [{ path, v: o }] : []
  return [...own, ...Object.entries(o).flatMap(([k, x]) => verifiables(x, `${path}.${k}`))]
}

/** Render the Flights tab exactly as App does for a trip. */
function renderFlights(trip: Trip): string {
  const p = pack(trip.to)
  return renderToStaticMarkup(
    createElement(FlightsTab, {
      pack: p,
      origin: effectiveOrigin(p, trip.from),
      requestedOrigin: trip.from,
      noRoute: noVerifiedRoute(p, trip.from),
      guidePack: airportGuidePackFor(hubs, trip, getPack),
    }),
  )
}

describe('Paris pack (airport-focused CDG)', () => {
  it('validates and has the pack-level basics', () => {
    expect(validatePack(paris, validate, 'paris')).toEqual([])
    expect(paris.flights.destinationAirport).toBe('CDG')
    expect(paris.timezone).toBe('Europe/Paris')
    expect(paris.currency).toBe('EUR')
    expect(paris.airportGuide?.airport).toBe('CDG')
  })
  it('is registered last in index.json, so it is the 6th picker entry and the five hubs keep their order', () => {
    expect(destinations.map((d) => d.slug)).toEqual([...Object.values(HUBS), 'paris'])
    expect(hubs.map((h) => h.code)).toEqual([...Object.keys(HUBS), 'CDG'])
    expect(hubs.at(-1)).toEqual({ code: 'CDG', slug: 'paris', name: 'Paris' })
  })
  it('has no arrival lounges, no invented inbound routes and no places or itinerary', () => {
    expect(paris.flights.arrivalLounges).toEqual([])
    expect(paris.flights.origins).toEqual({})
    expect(paris.places).toEqual([])
    expect(paris.itinerary.blocks).toEqual([])
    expect(JSON.stringify(paris.airportGuide)).not.toMatch(/arrival lounge/i)
  })
  it('every verified item has verifiedAt 2026-12-15 and sources; unverified guide items say what is unconfirmed', () => {
    const all = verifiables(paris)
    const verified = all.filter((x) => x.v.verified === true)
    expect(verified.length).toBeGreaterThan(0)
    for (const { path, v } of verified) {
      expect(v.verifiedAt, path).toBe('2026-12-15')
      expect((v.sources as string[] | undefined)?.length, path).toBeGreaterThan(0)
    }
    const g = paris.airportGuide!
    for (const it of [...(g.corrections ?? []), ...g.sections.flatMap((s) => s.items)]) if (!it.verified) expect(it.note, it.id).toBeTruthy()
  })
  it('leave-by is an unverified ESTIMATE for CX260 11:35 with its inputs', () => {
    const lb = paris.airportGuide!.leaveBy!
    expect(lb.verified).toBe(false)
    expect(lb.flight).toMatch(/CX260.*11:35/)
    expect(lb.inputs.join(' ')).toMatch(/07:35.*10:35/)
    expect(lb.rows.length).toBeGreaterThanOrEqual(2)
  })
  it('hotel rates are labelled "quoted 15 Dec for 21–22 Dec" and unverified; IHG hotels are flagged', () => {
    for (const h of paris.hotels) {
      expect(h.rateQuote?.label, h.id).toBe('quoted 15 Dec for 21–22 Dec')
      expect(h.rateQuote?.verified, h.id).toBe(false)
    }
    expect(paris.hotels.filter((h) => h.program === 'ihg-diamond-ambassador').map((h) => h.id).sort()).toEqual([
      'holiday-inn-express-paris-cdg',
      'holiday-inn-paris-cdg',
    ])
  })
  it('carries the corrections: lounge opens 07:00 and Roissybus is discontinued', () => {
    const fixes = paris.airportGuide!.corrections!.map((c) => `${c.title} ${c.body}`).join('\n')
    expect(fixes).toMatch(/opens 07:00, not 07:30/)
    expect(fixes).toMatch(/Roissybus.*28 Feb 2026/)
    expect(paris.airportGuide!.lounges!.find((l) => l.id === 'cdg-cathay-pacific-lounge')?.notes).toMatch(/07:00–12:00/)
  })
  it('the only Paris route anywhere is CX260 CDG → HKG, unverified, with no arrival lounges', () => {
    const cdg = destinations.map((d) => [d.slug, pack(d.slug).flights.origins.CDG] as const).filter(([, o]) => o)
    expect(cdg.map(([s]) => s)).toEqual(['hong-kong'])
    const o = cdg[0][1]!
    expect(o.routes.map((r) => [r.path, r.carriers, r.flightNumbers, r.verified])).toEqual([[['CDG', 'HKG'], ['CX'], ['CX 260'], false]])
    expect(o.lounges).toEqual({ departure: [], transit: [], arrival: [] })
  })
})

describe('airport-guide validation', () => {
  it('rejects unverified guide items without a note, verified items without sources, and a mismatched airport', () => {
    const a = structuredClone(paris)
    delete a.airportGuide!.sections[0].items[2].note
    expect(referentialErrors(a).join('\n')).toMatch(/unverified but has no note/)
    const b = structuredClone(paris)
    b.airportGuide!.corrections![0].sources = []
    expect(referentialErrors(b).join('\n')).toMatch(/verified but has no sources/)
    const c = structuredClone(paris)
    c.airportGuide!.airport = 'ORY'
    expect(referentialErrors(c).join('\n')).toMatch(/airportGuide.airport ORY/)
    const d = structuredClone(paris)
    ;(d.airportGuide!.leaveBy as { verified: boolean }).verified = true
    expect(validatePack(d, validate).length).toBeGreaterThan(0)
  })
})

describe('URL hash with Paris', () => {
  it('parses #/cdg/hong-kong/7 as Paris → Hong Kong and round-trips', () => {
    expect(parseTripHash(hubs, '#/cdg/hong-kong/7')).toEqual({ from: 'CDG', to: 'hong-kong', days: 7 })
    expect(initialTrip(hubs, parseTripHash(hubs, '#/cdg/hong-kong/7'), undefined)).toEqual(t('CDG', 'hong-kong'))
    expect(formatTripHash(t('CDG', 'hong-kong'))).toBe('#/cdg/hong-kong/7')
  })
  it('parses Paris as a destination, including legacy #/paris/7 (From = HKG)', () => {
    expect(parseTripHash(hubs, '#/hkg/paris/3')).toEqual({ from: 'HKG', to: 'paris', days: 3 })
    expect(parseTripHash(hubs, '#/paris/7')).toEqual({ from: 'HKG', to: 'paris', days: 7 })
    expect(parseTripHash(hubs, '#/par/hong-kong/7')).toEqual({})
  })
  it('never lands on CDG → Paris', () => {
    expect(normalizeTrip(hubs, { from: 'CDG', to: 'paris' })).toEqual(t('HKG', 'paris'))
  })
})

describe('the 20 hub pairs are unchanged', () => {
  it('each resolves from its hash with no fallback, no "no route" state and no airport guide', () => {
    let n = 0
    for (const [from] of Object.entries(HUBS)) {
      for (const [toCode, to] of Object.entries(HUBS)) {
        if (from === toCode) continue
        const trip = initialTrip(hubs, parseTripHash(hubs, `#/${from.toLowerCase()}/${to}/7`), undefined)
        expect(trip, `${from}→${to}`).toEqual(t(from, to))
        const p = pack(to)
        expect(effectiveOrigin(p, from)).toBe(from)
        expect(activeOrigins(p, from)).toEqual([from])
        expect(noVerifiedRoute(p, from), `${from}→${to}`).toBe(false)
        expect(airportGuidePackFor(hubs, trip, getPack), `${from}→${to}`).toBeUndefined()
        expect(carriersSummary(p, from)).toMatch(new RegExp(`^Fly .+ from ${from} to ${toCode}$`))
        const html = renderFlights(trip)
        expect(html).not.toMatch(/No verified|airport guide|routes in this pack yet/)
        n++
      }
    }
    expect(n).toBe(20)
  })
})

describe('Paris in the picker', () => {
  it('picking Paris as From when To = Paris swaps (same-city guard)', () => {
    expect(withFrom(hubs, t('HKG', 'paris'), 'CDG')).toEqual(t('CDG', 'hong-kong'))
    expect(withFrom(hubs, t('SIN', 'paris'), 'CDG')).toEqual(t('CDG', 'singapore'))
    expect(withFrom(hubs, t(ANY_ORIGIN, 'paris'), 'CDG')).toEqual(t('CDG', 'hong-kong'))
  })
  it('picking Paris as To when From = Paris swaps', () => {
    expect(withTo(hubs, t('CDG', 'hong-kong'), 'paris')).toEqual(t('HKG', 'paris'))
    expect(withTo(hubs, t('CDG', 'sydney', 10), 'paris')).toEqual(t('SYD', 'paris', 10))
    expect(withTo(hubs, t('HKG', 'singapore'), 'paris')).toEqual(t('HKG', 'paris'))
  })
  it('swap and From changes involving Paris', () => {
    expect(swapTrip(hubs, t('CDG', 'hong-kong'))).toEqual(t('HKG', 'paris'))
    expect(swapTrip(hubs, t(ANY_ORIGIN, 'paris'))).toEqual(t('CDG', 'hong-kong'))
    expect(withFrom(hubs, t('HKG', 'singapore'), 'CDG')).toEqual(t('CDG', 'singapore'))
  })
  it('no sequence of operations across six hubs produces From = To', () => {
    let cur = t('CDG', 'hong-kong')
    const codes = [...hubs.map((h) => h.code), ANY_ORIGIN]
    for (let i = 0; i < 300; i++) {
      const op = i % 3
      if (op === 0) cur = withFrom(hubs, cur, codes[(i * 5) % codes.length])
      else if (op === 1) cur = withTo(hubs, cur, hubs[(i * 7) % hubs.length].slug)
      else cur = swapTrip(hubs, cur)
      expect(hubs.find((h) => h.slug === cur.to)?.code).not.toBe(cur.from)
    }
  })
})

describe('Flights tab with Paris', () => {
  it('Paris → Hong Kong shows the CDG guide, CX260 and no "no route" message', () => {
    const trip = t('CDG', 'hong-kong')
    expect(noVerifiedRoute(pack('hong-kong'), 'CDG')).toBe(false)
    expect(airportGuidePackFor(hubs, trip, getPack)?.slug).toBe('paris')
    expect(carriersSummary(pack('hong-kong'), 'CDG')).toBe('Fly CX from CDG to HKG')
    const html = renderFlights(trip)
    expect(html).toContain('CDG airport guide')
    expect(html).toContain('CX 260')
    expect(html).toContain('ESTIMATE')
    expect(html).toContain('Corrections')
    expect(html).toContain('Departure lounges at CDG: see the airport guide above.')
    expect(html).not.toMatch(/No verified (CDG → HKG )?route/)
    // The guide comes before the route list.
    expect(html.indexOf('CDG airport guide')).toBeLessThan(html.indexOf('Best routes'))
  })
  it('Paris → another hub shows the guide and "no verified route" with no substitute routes', () => {
    const p = pack('singapore')
    expect(noVerifiedRoute(p, 'CDG')).toBe(true)
    expect(noRouteSummary(p, 'CDG')).toBe('No verified CDG → SIN route yet')
    const html = renderFlights(t('CDG', 'singapore'))
    expect(html).toContain('No verified CDG → SIN route yet')
    expect(html).toContain('CDG airport guide')
    expect(html).not.toContain('Best routes')
    expect(html).not.toContain('HKG → SIN')
  })
  it('a hub → Paris (empty origins and arrival lounges) renders the guide and the message without crashing', () => {
    expect(noVerifiedRoute(paris, 'HKG')).toBe(true)
    expect(noVerifiedRoute(paris, ANY_ORIGIN)).toBe(true)
    expect(noRouteSummary(paris, ANY_ORIGIN)).toBe('No verified route to CDG yet')
    for (const trip of [t('HKG', 'paris'), t(ANY_ORIGIN, 'paris')]) {
      const html = renderFlights(trip)
      expect(html).toMatch(/No verified (HKG → CDG )?route/)
      expect(html).toContain('CDG airport guide')
      expect(html).not.toContain('Arrival ·')
    }
  })
})

const REFERENCE_INTRO =
  'Reference guide for departing CDG Terminal 2A on Cathay Pacific. Flight-specific timings apply only to CX260 to Hong Kong on 22 Dec 2026.'
const NO_ROUTE_COPY = 'No route is loaded for this airport pair. No substitute routes are shown.'
const APPROX = 'Map location is approximate and has not been independently verified.'
/** All nine ordered Paris pairs without a loaded route: CDG → 4 other hubs, 5 hubs → Paris. */
const UNSUPPORTED_PARIS_PAIRS: Trip[] = [
  ...(['singapore', 'new-york', 'san-francisco', 'sydney'] as const).map((to) => t('CDG', to)),
  ...Object.keys(HUBS).map((from) => t(from, 'paris')),
]
const guide = () => paris.airportGuide!
const guideItem = (id: string) =>
  [...(guide().corrections ?? []), ...guide().sections.flatMap((s) => s.items)].find((it) => it.id === id)!
const hotel = (id: string) => paris.hotels.find((h) => h.id === id)!
// React escapes apostrophes in SSR output.
const unescape = (html: string) => html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')

describe('P1.1 CX260 personalisation only for CDG → HKG', () => {
  it('there are exactly nine unsupported Paris pairs', () => {
    expect(UNSUPPORTED_PARIS_PAIRS).toHaveLength(9)
    for (const trip of UNSUPPORTED_PARIS_PAIRS) expect(noVerifiedRoute(pack(trip.to), trip.from), `${trip.from}→${trip.to}`).toBe(true)
  })
  it.each(UNSUPPORTED_PARIS_PAIRS.map((x) => [`${x.from} → ${x.to}`, x] as const))(
    '%s shows the reference guide with no personal flight, no leave-by table and no "still applies"',
    (_, trip) => {
      const html = unescape(renderFlights(trip))
      expect(html).toContain('CDG airport guide')
      expect(html).toContain(REFERENCE_INTRO)
      expect(html).toContain(NO_ROUTE_COPY)
      expect(html).not.toContain('Your flight')
      expect(html).not.toContain('ESTIMATE')
      expect(html).not.toContain('Suggested leave-by')
      expect(html).not.toContain('guide-leave-by')
      expect(html).not.toMatch(/still applies/i)
      expect(html).not.toMatch(/only added once checked/i)
      expect(html).not.toContain('Best routes')
    },
  )
  it('Any origin → Paris is not personalised either', () => {
    const html = unescape(renderFlights(t(ANY_ORIGIN, 'paris')))
    expect(html).toContain(REFERENCE_INTRO)
    expect(html).not.toContain('Your flight')
    expect(html).not.toContain('ESTIMATE')
  })
  it('CDG → HKG shows the personal flight item and leave-by table, without the reference intro', () => {
    const html = unescape(renderFlights(t('CDG', 'hong-kong')))
    expect(html).toContain('Your flight: CX260 CDG → HKG')
    expect(html).toContain('ESTIMATE')
    expect(html).toContain('id="guide-leave-by"')
    expect(html).not.toContain(REFERENCE_INTRO)
    expect(html).not.toContain(NO_ROUTE_COPY)
  })
  it('AirportGuide decides from origin + destination airport', () => {
    const r = (origin: string, dest: string) => renderToStaticMarkup(createElement(AirportGuide, { pack: paris, origin, destinationAirport: dest }))
    expect(r('CDG', 'HKG')).toContain('Your flight')
    expect(r('HKG', 'CDG')).not.toContain('Your flight')
    expect(r('CDG', 'SIN')).not.toContain('ESTIMATE')
  })
})

describe('P1.2 other-chain label makes no Amex/IHG negative claim', () => {
  it('reads "Other chain"', () => {
    expect(PROGRAM_LABEL['other-chain']).toBe('Other chain')
    const html = renderFlights(t('CDG', 'hong-kong'))
    expect(html).not.toMatch(/no IHG\/Amex perks/)
    expect(agentsMd).toContain('Chain hotel without a confirmed IHG or Amex benefit in this pack')
  })
})

describe('P1.3 / P1.4 Paris hotels: approximate pins, not verified', () => {
  it('all 8 hotels are unverified with sources, no verifiedAt, the approximate-location note and a name+address Maps query', () => {
    expect(paris.hotels).toHaveLength(8)
    for (const h of paris.hotels) {
      expect(h.verified, h.id).toBe(false)
      expect(h.verifiedAt, h.id).toBeUndefined()
      expect(h.sources?.length, h.id).toBeGreaterThan(0)
      expect(h.notes?.endsWith(APPROX), h.id).toBe(true)
      expect(h.locationApproximate, h.id).toBe(true)
      expect(h.googleMapsQuery?.startsWith(h.name), h.id).toBe(true)
      if (h.address) expect(h.googleMapsQuery, h.id).toContain(h.address.split(',')[0])
      expect(h.googleMapsQuery, h.id).not.toMatch(/\d+\.\d{3,}/)
    }
  })
  it('Maps links use the query, never coordinates; distances between approximate pins are suppressed', () => {
    for (const h of paris.hotels) {
      const url = mapsLinkFor(h)!
      expect(url).toContain(encodeURIComponent(h.googleMapsQuery!))
      expect(url).not.toContain(String(h.lat))
    }
    const { googleMapsQuery: _q, ...noQuery } = hotel('hilton-paris-cdg')
    expect(mapsLinkFor(noQuery)).toBeUndefined()
    expect(distanceIsMeaningful(hotel('holiday-inn-paris-cdg'), hotel('hilton-paris-cdg'))).toBe(false)
    const html = renderToStaticMarkup(
      createElement(DetailSheet, { pack: paris, item: hotel('hilton-paris-cdg'), homeBase: hotel('holiday-inn-paris-cdg'), onClose: () => {} }),
    )
    expect(html).toContain('Map position is approximate')
    expect(html).not.toMatch(/min walk|straight-line from/)
    expect(html).not.toContain(String(hotel('hilton-paris-cdg').lat))
  })
  it('Sheraton note is exact and has no superlative', () => {
    expect(hotel('sheraton-paris-cdg').notes).toBe(
      `Inside Terminal 2, with direct access to trains, taxis and car rental. Marriott Bonvoy. No IHG points. ${APPROX}`,
    )
    expect(JSON.stringify(paris)).not.toMatch(/closest bed/)
  })
})

describe('P2 lounge, leave-by and neighbourhood corrections', () => {
  it('Cathay and Admirals cards stay verified (hours/amenities) and carry no status eligibility themselves', () => {
    const [cx, aa, prime] = guide().lounges!
    expect([cx.id, cx.verified, aa.id, aa.verified, prime.id, prime.verified]).toEqual([
      'cdg-cathay-pacific-lounge', true, 'cdg-aa-admirals-club', true, 'cdg-prime-class-lounge', false,
    ])
    for (const l of [cx, aa]) expect(`${l.accessNote ?? ''} ${l.notes ?? ''}`, l.id).not.toMatch(/Emerald|Sapphire/)
  })
  it('status eligibility is a separate unverified item rendered directly below each lounge', () => {
    const cxItem = guideItem('lg-cathay-status-access')
    expect(cxItem.body).toBe(
      "Emerald/Sapphire access at this lounge is reported by secondary sources. Cathay's published admission rules are general. Confirm access on the day.",
    )
    expect([cxItem.loungeId, cxItem.verified]).toEqual(['cdg-cathay-pacific-lounge', false])
    const aaItem = guideItem('lg-aa-status-access')
    expect([aaItem.loungeId, aaItem.verified]).toEqual(['cdg-aa-admirals-club', false])
    const html = unescape(renderFlights(t('CDG', 'hong-kong')))
    const pos = (x: string) => html.indexOf(x)
    expect(pos('Cathay Pacific Lounge')).toBeLessThan(pos(cxItem.body))
    expect(pos(cxItem.body)).toBeLessThan(pos('American Airlines Admirals Club'))
    expect(pos('American Airlines Admirals Club')).toBeLessThan(pos(aaItem.body))
    expect(pos(aaItem.body)).toBeLessThan(pos('Prime Class lounge'))
  })
  it('taxi window covers the full traffic allowance and the RER row adds up', () => {
    const [taxi, rer] = guide().leaveBy!.rows
    const hm = (x: string) => x.match(/\d\d:\d\d/g)!.map((v) => +v.slice(0, 2) * 60 + +v.slice(3))
    const [tl0, tl1] = hm(taxi.leaveBy)
    expect(taxi.arriveBy).toBe('≈ 07:55–08:35')
    expect(hm(taxi.arriveBy!)).toEqual([tl0 + 35 + 20, tl1 + 60 + 20])
    expect(taxi.basis).toMatch(/full traffic allowance/)
    const [rl0, rl1] = hm(rer.leaveBy)
    expect(hm(rer.arriveBy!)).toEqual([rl0 + 10 + 45 + 10 + 15, rl1 + 10 + 50 + 10 + 15])
  })
  it('no compass claim for Roissy; Holiday Inn Express sits under its own unverified Parking PR stop', () => {
    expect(JSON.stringify(paris)).not.toMatch(/west of the airport/)
    const nb = paris.map.neighbourhoods.find((n) => n.id === hotel('holiday-inn-express-paris-cdg').neighbourhoodId)!
    expect([nb.name, nb.verified]).toEqual(['CDGVAL stop: Parking PR', false])
    expect(paris.hotels.filter((h) => h.neighbourhoodId === nb.id).map((h) => h.id)).toEqual(['holiday-inn-express-paris-cdg'])
  })
  it('"(recommended)" only appears for packs with itinerary blocks', () => {
    expect([3, 5, 7, 10].map((n) => dayOptionLabel(paris, n))).toEqual(['3 days', '5 days', '7 days', '10 days'])
    expect(dayOptionLabel(pack('singapore'), pack('singapore').recommendedDays)).toMatch(/\(recommended\)$/)
  })
  it('rate quote notes render in both the airport guide and the Hotels tab (fallback "Not rechecked")', () => {
    const note = hotel('sheraton-paris-cdg').rateQuote!.note!
    const hotelsHtml = renderToStaticMarkup(
      createElement(HotelsTab, { pack: paris, homeBaseId: paris.defaultHomeBaseId, onSetHomeBase: () => {}, onOpen: () => {} }),
    )
    expect(unescape(renderFlights(t('CDG', 'hong-kong')))).toContain(note)
    expect(unescape(hotelsHtml)).toContain(note)
    const bare = structuredClone(paris)
    bare.hotels.forEach((h) => delete h.rateQuote!.note)
    const bareHtml = renderToStaticMarkup(
      createElement(HotelsTab, { pack: bare, homeBaseId: bare.defaultHomeBaseId, onSetHomeBase: () => {}, onOpen: () => {} }),
    )
    expect(bareHtml.match(/Not rechecked/g)).toHaveLength(8)
  })
  it('no-route copy and verification wording (README and pack summary)', () => {
    expect(paris.flights.notes).toContain(NO_ROUTE_COPY)
    expect(paris.flights.notes).not.toMatch(/once checked/)
    const wording =
      'Verified guide facts carry a date and official sources. Secondary reports, search excerpts, traveller-supplied flight details and rate quotes are identified separately. Map positions are approximate.'
    expect(guide().summary).toContain(wording)
    expect(readmeMd).toContain(wording)
  })
})

describe('P2.10 / P2.12 validator: explanations and section structure', () => {
  const errs = (mutate: (p: DestinationPack) => void) => {
    const p = structuredClone(paris)
    mutate(p)
    return referentialErrors(p).join('\n')
  }
  it('rejects missing or whitespace-only explanations', () => {
    expect(errs((p) => (p.airportGuide!.sections[0].items[2].note = '   '))).toMatch(/unverified but has no note/)
    expect(errs((p) => delete p.airportGuide!.lounges![2].notes)).toMatch(/lounges\[2\].*unverified but has no notes/)
    expect(errs((p) => (p.airportGuide!.lounges![2].notes = ' \n '))).toMatch(/lounges\[2\].*unverified but has no notes/)
    expect(errs((p) => delete p.hotels[0].notes)).toMatch(/hotels\[0\].*unverified but has no notes/)
    expect(errs((p) => (p.hotels[0].notes = '  '))).toMatch(/hotels\[0\].*unverified but has no notes/)
    expect(errs((p) => delete p.hotels[1].rateQuote!.note)).toMatch(/rateQuote is unverified but has no note/)
    expect(errs((p) => (p.hotels[1].rateQuote!.note = ' '))).toMatch(/rateQuote is unverified but has no note/)
    expect(errs((p) => delete p.airportGuide!.leaveBy!.note)).toMatch(/leaveBy is an estimate but has no note/)
    expect(errs((p) => (p.airportGuide!.leaveBy!.note = '\t'))).toMatch(/leaveBy is an estimate but has no note/)
  })
  it('hub packs (no airport guide) are not subject to the hotel-notes rule', () => {
    for (const slug of Object.values(HUBS)) {
      const p = structuredClone(pack(slug))
      p.hotels.forEach((h) => delete h.notes)
      expect(referentialErrors(p).join('\n'), slug).not.toMatch(/no notes/)
    }
  })
  it('rejects duplicate section kinds and missing check-in / lounges sections', () => {
    expect(errs((p) => p.airportGuide!.sections.push({ ...structuredClone(p.airportGuide!.sections[4]), id: 'sec-security-2', items: [] }))).toMatch(
      /kind "security" appears 2 times/,
    )
    expect(errs((p) => (p.airportGuide!.sections = p.airportGuide!.sections.filter((s) => s.kind !== 'check-in')))).toMatch(
      /leaveBy needs exactly one "check-in" section/,
    )
    expect(errs((p) => (p.airportGuide!.sections = p.airportGuide!.sections.filter((s) => s.kind !== 'lounges')))).toMatch(
      /lounges needs exactly one "lounges" section/,
    )
    expect(errs((p) => p.airportGuide!.sections.push({ ...structuredClone(p.airportGuide!.sections[0]), id: 'sec-check-in-2', items: [] }))).toMatch(
      /kind "check-in" appears 2 times[\s\S]*exactly one "check-in"/,
    )
  })
  it('rejects bad lounge links and flight-specific content without a personal flight', () => {
    expect(errs((p) => (guideItemOf(p, 'lg-aa-status-access').loungeId = 'nope'))).toMatch(/loungeId "nope" is not an airportGuide lounge/)
    expect(errs((p) => (p.airportGuide!.sections[0].items[0].loungeId = 'cdg-cathay-pacific-lounge'))).toMatch(/not in the lounges section/)
    expect(errs((p) => delete p.airportGuide!.personalFlight)).toMatch(/flightSpecific but airportGuide has no personalFlight[\s\S]*leaveBy needs airportGuide.personalFlight/)
  })
})

function guideItemOf(p: DestinationPack, id: string) {
  return p.airportGuide!.sections.flatMap((s) => s.items).find((it) => it.id === id)!
}

/**
 * P2.11 OFFICIAL-tier-only verified policy. Records sourced from secondary sites, search excerpts, estimates or the
 * traveller stay unverified. Verified records may cite only these reviewed, exact official URLs (no hostname allowlist).
 */
const OFFICIAL_URLS = new Set([
  'https://www.cathaypacific.com/cx/en_HK/destinations/airports/charles-de-gaulle-airport.html',
  'https://www.cathaypacific.com/cx/en_HK/destinations/lounges/paris-cdg/cathay-pacific-lounge.html',
  'https://flights.cathaypacific.com/content/cx/en_AU/destinations/lounges/all-lounges-admittance.html',
  'https://www.cxagents.com/ta/fr_FR/news/2025/changement-de-terminal-a-l-aeroport-paris---charles-de-gaulle--c.html',
  'https://www.qantas.com/en-gb/at-the-airport/lounges/locations/paris-partner',
  'https://www.aa.com/web/i18n/travelInformation/airportAmenities/cdg-club.html',
  'https://www.ratp.fr/en/titres-et-tarifs/ticket-paris-region-aeroports',
  'https://www.hilton.com/en/hotels/cdghitw-hilton-paris-charles-de-gaulle-airport/hotel-location/',
  'https://www.citizenm.com/hotels/europe/paris/charles-de-gaulle-airport-hotel',
  'https://all.accor.com/hotel/1014/index.en.shtml',
  'https://www.radissonhotels.com/en-us/hotels/radisson-blu-paris-roissy-cdg-airport',
])

describe('P2.11 Paris verified policy (OFFICIAL tier only)', () => {
  it('every verified record cites only reviewed official URLs', () => {
    for (const { path, v } of verifiables(paris).filter((x) => x.v.verified === true && x.path !== '$')) {
      for (const u of v.sources as string[]) expect(OFFICIAL_URLS.has(u), `${path}: ${u}`).toBe(true)
    }
  })
  it.each([
    ['Roissybus correction', 'fix-roissybus'],
    ['Cathay lounge Emerald/Sapphire eligibility', 'lg-cathay-status-access'],
    ['Admirals Club eligibility', 'lg-aa-status-access'],
    ['Priority Pass / Centurion conclusions', 'lg-pp-amex'],
    ['taxi fares and times (excerpt)', 'gt-taxi'],
    ['ride-hail (excerpt)', 'gt-vtc'],
    ['RER timing (excerpt)', 'gt-rer-time'],
    ['RER station details', 'gt-rer-station'],
    ['security rules (excerpt)', 'sc-liquids'],
    ['CX260 schedule (traveller-supplied)', 'ci-cx260'],
    ['Cathay lounge secondary details', 'lg-cathay-busy'],
  ])('%s stays unverified', (_, id) => {
    expect(guideItem(id).verified).toBe(false)
  })
  it('Prime Class, the leave-by estimate, all 8 rates, HIX breakfast and the CX260 route stay unverified', () => {
    expect(guide().lounges!.find((l) => l.id === 'cdg-prime-class-lounge')!.verified).toBe(false)
    expect(guide().leaveBy!.verified).toBe(false)
    expect(paris.hotels.map((h) => h.rateQuote!.verified)).toEqual(Array(8).fill(false))
    const hix = hotel('holiday-inn-express-paris-cdg')
    expect(hix.notes).toMatch(/Unconfirmed: breakfast included/)
    expect(hix.verified).toBe(false)
    expect(pack('hong-kong').flights.origins.CDG.routes.every((r) => !r.verified)).toBe(true)
  })
})
