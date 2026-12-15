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
