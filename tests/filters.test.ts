import { describe, expect, it } from 'vitest'
import { EMPTY_FILTER, filterPlaces, hotelsInNeighbourhoods, sortByDistance, toggle } from '../src/lib/filters'
import type { DestinationPack, Place } from '../src/types/destination'
import singapore from '../destinations/singapore.json'

const p = (id: string, category: Place['category'], tags: Place['tags'], clean = false, lat = 1.29, lng = 103.84): Place => ({
  id,
  name: id,
  category,
  tags,
  neighbourhoodId: 'n',
  lat,
  lng,
  description: id,
  verified: false,
  ...(clean ? { cleanEating: { highlights: ['salad'] } } : {}),
})

const places = [
  p('star', 'restaurant', ['michelin-1star'], true),
  p('newstar', 'restaurant', ['michelin-1star', 'new-michelin']),
  p('hawker', 'restaurant', ['local-traditional', 'hawker'], true),
  p('wine', 'wine-bar', ['natural-wine'], true),
  p('coffee', 'coffee', ['specialty-coffee']),
  p('pool', 'gym-pool', ['pool']),
  p('museum', 'activity', ['museum']),
]
const ids = (xs: Place[]) => xs.map((x) => x.id)

describe('filterPlaces', () => {
  it('empty filter returns everything', () => {
    expect(ids(filterPlaces(places, EMPTY_FILTER))).toEqual(ids(places))
  })
  it('filters by category (OR across selected categories)', () => {
    expect(ids(filterPlaces(places, { ...EMPTY_FILTER, categories: ['coffee'] }))).toEqual(['coffee'])
    expect(ids(filterPlaces(places, { ...EMPTY_FILTER, categories: ['coffee', 'wine-bar'] }))).toEqual(['wine', 'coffee'])
  })
  it('restaurant sub-tags narrow restaurants only', () => {
    const f = { ...EMPTY_FILTER, categories: ['restaurant' as const], restaurantTags: ['new-michelin' as const] }
    expect(ids(filterPlaces(places, f))).toEqual(['newstar'])
    const g = { ...EMPTY_FILTER, restaurantTags: ['local-traditional' as const, 'michelin-1star' as const] }
    // non-restaurants untouched when no category filter is set
    expect(ids(filterPlaces(places, g))).toEqual(['star', 'newstar', 'hawker', 'wine', 'coffee', 'pool', 'museum'])
    const h = { ...EMPTY_FILTER, restaurantTags: ['local-traditional' as const] }
    expect(ids(filterPlaces(places, h))).toEqual(['hawker', 'wine', 'coffee', 'pool', 'museum'])
  })
  it('clean eating hides restaurants without picks, leaves other categories', () => {
    const f = { ...EMPTY_FILTER, cleanEating: true }
    expect(ids(filterPlaces(places, f))).toEqual(['star', 'hawker', 'wine', 'coffee', 'pool', 'museum'])
    const g = { ...EMPTY_FILTER, categories: ['restaurant' as const], restaurantTags: ['michelin-1star' as const], cleanEating: true }
    expect(ids(filterPlaces(places, g))).toEqual(['star'])
  })
})

describe('sortByDistance', () => {
  it('sorts nearest first with name tie-break', () => {
    const origin = { lat: 1.29, lng: 103.84 }
    const xs = [p('far', 'coffee', [], false, 1.3, 103.9), p('b-near', 'coffee', [], false, 1.291, 103.84), p('a-near', 'coffee', [], false, 1.291, 103.84)]
    const out = sortByDistance(xs, origin)
    expect(out.map((x) => x.item.id)).toEqual(['a-near', 'b-near', 'far'])
    expect(out[0].km).toBeCloseTo(0.111, 2)
  })
})

describe('helpers', () => {
  it('toggle adds/removes', () => {
    expect(toggle(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggle(['a', 'b'], 'a')).toEqual(['b'])
  })
  it('hotelsInNeighbourhoods', () => {
    const pack = singapore as unknown as DestinationPack
    expect(hotelsInNeighbourhoods(pack.hotels, [])).toHaveLength(pack.hotels.length)
    const rq = hotelsInNeighbourhoods(pack.hotels, ['robertson-quay'])
    expect(rq.length).toBeGreaterThan(0)
    expect(rq.every((h) => h.neighbourhoodId === 'robertson-quay')).toBe(true)
  })
  it('Singapore has clean-eating restaurants and every restaurant sub-chip matches something', () => {
    const pack = singapore as unknown as DestinationPack
    for (const t of ['michelin-1star', 'new-michelin', 'local-traditional'] as const) {
      expect(filterPlaces(pack.places, { ...EMPTY_FILTER, categories: ['restaurant'], restaurantTags: [t] }).length).toBeGreaterThan(0)
    }
    expect(filterPlaces(pack.places, { ...EMPTY_FILTER, categories: ['restaurant'], cleanEating: true }).length).toBeGreaterThan(0)
  })
})

import { sanitizeFilter } from '../src/lib/filters'
describe('sanitizeFilter', () => {
  it('discards malformed persisted values', () => {
    expect(sanitizeFilter({ categories: null })).toEqual({ categories: [], restaurantTags: [], cleanEating: false })
    expect(sanitizeFilter('x')).toEqual({ categories: [], restaurantTags: [], cleanEating: false })
    expect(sanitizeFilter({ categories: ['coffee', 'nope', 3], restaurantTags: ['new-michelin', 'x'], cleanEating: 'yes' })).toEqual({
      categories: ['coffee'],
      restaurantTags: ['new-michelin'],
      cleanEating: false,
    })
  })
})
