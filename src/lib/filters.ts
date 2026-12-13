import type { Hotel, LatLng, Place, PlaceCategory, PlaceTag } from '../types/destination'
import { PLACE_CATEGORIES } from '../types/destination'
import { haversineKm } from './geo'

/** Restaurant sub-chips shown under the Restaurants chip. */
export const RESTAURANT_SUBTAGS = ['michelin-1star', 'new-michelin', 'local-traditional'] as const satisfies readonly PlaceTag[]
export type RestaurantSubtag = (typeof RESTAURANT_SUBTAGS)[number]

export interface PlaceFilter {
  /** Empty = all categories. */
  categories: PlaceCategory[]
  /** Restaurant sub-tags; empty = any. Applies to restaurants only (OR within the set). */
  restaurantTags: RestaurantSubtag[]
  /** When true, restaurants without cleanEating picks are hidden (other categories unaffected). */
  cleanEating: boolean
}

export const EMPTY_FILTER: PlaceFilter = { categories: [], restaurantTags: [], cleanEating: false }

/** Runtime-validate a persisted filter; invalid fields fall back to EMPTY_FILTER values. */
export function sanitizeFilter(raw: unknown): PlaceFilter {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const pick = <T extends string>(v: unknown, allowed: readonly T[]): T[] =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is T => (allowed as readonly unknown[]).includes(x)))] : []
  return {
    categories: pick(r.categories, PLACE_CATEGORIES),
    restaurantTags: pick(r.restaurantTags, RESTAURANT_SUBTAGS),
    cleanEating: r.cleanEating === true,
  }
}

export function matchesFilter(place: Place, f: PlaceFilter): boolean {
  if (f.categories.length && !f.categories.includes(place.category)) return false
  if (place.category === 'restaurant') {
    if (f.restaurantTags.length && !f.restaurantTags.some((t) => place.tags.includes(t))) return false
    if (f.cleanEating && !hasCleanEating(place)) return false
  }
  return true
}

export function hasCleanEating(place: Place): boolean {
  return !!place.cleanEating && place.cleanEating.highlights.length > 0
}

export function filterPlaces(places: Place[], f: PlaceFilter): Place[] {
  return places.filter((p) => matchesFilter(p, f))
}

export interface WithDistance<T> {
  item: T
  km: number
}

/** Sort by straight-line distance from `origin`, ties broken by name for determinism. */
export function sortByDistance<T extends { lat: number; lng: number; name: string }>(items: T[], origin: LatLng): WithDistance<T>[] {
  return items
    .map((item) => ({ item, km: haversineKm(origin, item) }))
    .sort((a, b) => a.km - b.km || a.item.name.localeCompare(b.item.name))
}

export function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

export function hotelsInNeighbourhoods(hotels: Hotel[], neighbourhoodIds: string[]): Hotel[] {
  return neighbourhoodIds.length ? hotels.filter((h) => neighbourhoodIds.includes(h.neighbourhoodId)) : hotels
}
