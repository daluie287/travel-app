import { describe, expect, it } from 'vitest'
import {
  ANY_ORIGIN, activeOrigins, effectiveOrigin, formatTripHash, homeOriginFor, hubsFromPacks, initialTrip, normalizeTrip,
  parseTripHash, swapTrip, withFrom, withTo, type Hub, type Trip,
} from '../src/lib/trip'
import type { DestinationPack } from '../src/types/destination'
import singapore from '../destinations/singapore.json'

const hubs: Hub[] = [
  { code: 'HKG', slug: 'hong-kong', name: 'Hong Kong' },
  { code: 'SIN', slug: 'singapore', name: 'Singapore' },
  { code: 'JFK', slug: 'new-york', name: 'New York' },
  { code: 'SFO', slug: 'san-francisco', name: 'San Francisco' },
  { code: 'SYD', slug: 'sydney', name: 'Sydney' },
]
const t = (from: string, to: string, days: Trip['days'] = 7): Trip => ({ from, to, days })
const sg = singapore as unknown as DestinationPack

describe('hubs', () => {
  it('derives hubs from packs in index order, skipping missing packs', () => {
    const packs: Record<string, Partial<DestinationPack>> = {
      singapore: { flights: { destinationAirport: 'SIN' } as DestinationPack['flights'] },
      sydney: { flights: { destinationAirport: 'SYD' } as DestinationPack['flights'] },
    }
    const out = hubsFromPacks(
      [{ slug: 'singapore', name: 'Singapore' }, { slug: 'ghost', name: 'Ghost' }, { slug: 'sydney', name: 'Sydney' }],
      (s) => packs[s] as DestinationPack | undefined,
    )
    expect(out).toEqual([
      { code: 'SIN', slug: 'singapore', name: 'Singapore' },
      { code: 'SYD', slug: 'sydney', name: 'Sydney' },
    ])
  })
  it('home origin is HKG, or SYD when going to Hong Kong', () => {
    expect(homeOriginFor(hubs, 'singapore')).toBe('HKG')
    expect(homeOriginFor(hubs, 'hong-kong')).toBe('SYD')
    expect(homeOriginFor(hubs.filter((h) => h.code !== 'SYD'), 'hong-kong')).toBe('SIN')
  })
})

describe('URL hash', () => {
  it('parses #/<from>/<to>/<days>', () => {
    expect(parseTripHash(hubs, '#/hkg/singapore/7')).toEqual({ from: 'HKG', to: 'singapore', days: 7 })
    expect(parseTripHash(hubs, '#/syd/new-york/10')).toEqual({ from: 'SYD', to: 'new-york', days: 10 })
    expect(parseTripHash(hubs, '#/all/sydney/3')).toEqual({ from: ANY_ORIGIN, to: 'sydney', days: 3 })
    expect(parseTripHash(hubs, '#/SFO/hong-kong')).toEqual({ from: 'SFO', to: 'hong-kong' })
  })
  it('parses legacy #/<to>/<days>, assuming HKG (or SYD for Hong Kong)', () => {
    expect(parseTripHash(hubs, '#/singapore/7')).toEqual({ from: 'HKG', to: 'singapore', days: 7 })
    expect(parseTripHash(hubs, '#/hong-kong/5')).toEqual({ from: 'SYD', to: 'hong-kong', days: 5 })
    expect(parseTripHash(hubs, '#/sydney')).toEqual({ from: 'HKG', to: 'sydney' })
  })
  it('drops invalid parts', () => {
    expect(parseTripHash(hubs, '')).toEqual({})
    expect(parseTripHash(hubs, '#/')).toEqual({})
    expect(parseTripHash(hubs, '#/atlantis/7')).toEqual({ days: 7 })
    expect(parseTripHash(hubs, '#/hkg/atlantis/7')).toEqual({ from: 'HKG', days: 7 })
    expect(parseTripHash(hubs, '#/singapore/4')).toEqual({ from: 'HKG', to: 'singapore' })
    expect(parseTripHash(hubs, '#/hkg/singapore/7.0')).toEqual({ from: 'HKG', to: 'singapore' })
    expect(parseTripHash(hubs, '#/lhr/singapore/7')).toEqual({})
  })
  it('round-trips through formatTripHash', () => {
    for (const trip of [t('HKG', 'singapore'), t(ANY_ORIGIN, 'sydney', 3), t('JFK', 'san-francisco', 10)]) {
      expect(parseTripHash(hubs, formatTripHash(trip))).toEqual(trip)
    }
    expect(formatTripHash(t('HKG', 'singapore'))).toBe('#/hkg/singapore/7')
  })
})

describe('normalise and initial trip', () => {
  it('defaults to HKG → Singapore for 7 days', () => {
    expect(normalizeTrip(hubs, {})).toEqual(t('HKG', 'singapore', 7))
    expect(initialTrip(hubs, {}, undefined)).toEqual(t('HKG', 'singapore', 7))
  })
  it('never lands on From = To', () => {
    expect(normalizeTrip(hubs, { from: 'HKG', to: 'hong-kong' })).toEqual(t('SYD', 'hong-kong'))
    expect(normalizeTrip(hubs, { from: 'SIN', to: 'singapore' })).toEqual(t('HKG', 'singapore'))
  })
  it('replaces unknown origins and destinations', () => {
    expect(normalizeTrip(hubs, { from: 'LHR', to: 'atlantis', days: 5 })).toEqual(t('HKG', 'singapore', 5))
  })
  it('hash wins over storage, storage fills the gaps', () => {
    expect(initialTrip(hubs, { from: 'SYD', to: 'new-york' }, { from: 'HKG', to: 'singapore', days: 10 })).toEqual(t('SYD', 'new-york', 10))
    expect(initialTrip(hubs, {}, { from: 'SFO', to: 'sydney', days: 3 })).toEqual(t('SFO', 'sydney', 3))
    expect(initialTrip(hubs, {}, { to: 'hong-kong' })).toEqual(t('SYD', 'hong-kong', 7))
  })
})

describe('same-city guard and swap', () => {
  it('picking the destination city as From swaps', () => {
    expect(withFrom(hubs, t('HKG', 'singapore'), 'SIN')).toEqual(t('SIN', 'hong-kong'))
    expect(withFrom(hubs, t('JFK', 'sydney'), 'SFO')).toEqual(t('SFO', 'sydney'))
  })
  it('picking the destination city as From when From is "Any" uses the home hub', () => {
    expect(withFrom(hubs, t(ANY_ORIGIN, 'singapore'), 'SIN')).toEqual(t('SIN', 'hong-kong'))
    expect(withFrom(hubs, t(ANY_ORIGIN, 'hong-kong'), 'HKG')).toEqual(t('HKG', 'sydney'))
  })
  it('picking the origin city as To swaps', () => {
    expect(withTo(hubs, t('HKG', 'singapore'), 'hong-kong')).toEqual(t('SIN', 'hong-kong'))
    expect(withTo(hubs, t('HKG', 'singapore'), 'sydney')).toEqual(t('HKG', 'sydney'))
    expect(withTo(hubs, t(ANY_ORIGIN, 'singapore'), 'sydney')).toEqual(t(ANY_ORIGIN, 'sydney'))
  })
  it('ignores unknown values and keeps days', () => {
    const cur = t('HKG', 'singapore', 10)
    expect(withFrom(hubs, cur, 'LHR')).toBe(cur)
    expect(withTo(hubs, cur, 'atlantis')).toBe(cur)
    expect(withTo(hubs, cur, 'new-york').days).toBe(10)
  })
  it('swap exchanges From and To', () => {
    expect(swapTrip(hubs, t('HKG', 'sydney', 5))).toEqual(t('SYD', 'hong-kong', 5))
    expect(swapTrip(hubs, swapTrip(hubs, t('JFK', 'singapore')))).toEqual(t('JFK', 'singapore'))
  })
  it('swap with "Any origin" uses the home hub as the new destination', () => {
    expect(swapTrip(hubs, t(ANY_ORIGIN, 'singapore'))).toEqual(t('SIN', 'hong-kong'))
    expect(swapTrip(hubs, t(ANY_ORIGIN, 'hong-kong'))).toEqual(t('HKG', 'sydney'))
  })
  it('no sequence of operations produces From = To', () => {
    let cur = t('HKG', 'singapore')
    const codes = [...hubs.map((h) => h.code), ANY_ORIGIN]
    for (let i = 0; i < 200; i++) {
      const op = i % 3
      if (op === 0) cur = withFrom(hubs, cur, codes[(i * 7) % codes.length])
      else if (op === 1) cur = withTo(hubs, cur, hubs[(i * 3) % hubs.length].slug)
      else cur = swapTrip(hubs, cur)
      expect(hubs.find((h) => h.slug === cur.to)?.code).not.toBe(cur.from)
    }
  })
})

describe('origin fallback', () => {
  it('keeps a known origin or Any', () => {
    expect(effectiveOrigin(sg, 'SYD')).toBe('SYD')
    expect(effectiveOrigin(sg, ANY_ORIGIN)).toBe(ANY_ORIGIN)
    expect(activeOrigins(sg, ANY_ORIGIN).sort()).toEqual(Object.keys(sg.flights.origins).sort())
    expect(activeOrigins(sg, 'JFK')).toEqual(['JFK'])
  })
  it('falls back to HKG, then the first available origin', () => {
    expect(effectiveOrigin(sg, 'LHR')).toBe('HKG')
    const noHkg = structuredClone(sg)
    delete noHkg.flights.origins.HKG
    expect(effectiveOrigin(noHkg, 'LHR')).toBe(Object.keys(noHkg.flights.origins)[0])
    const none = structuredClone(sg)
    none.flights.origins = {}
    expect(effectiveOrigin(none, 'HKG')).toBe(ANY_ORIGIN)
  })
})
