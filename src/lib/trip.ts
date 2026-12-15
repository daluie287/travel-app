/**
 * From → To trip selection: pure logic for hubs, URL hash, same-city guard, swap and origin fallback.
 * Components stay thin; everything here is unit-tested in tests/trip.test.ts.
 */
import type { DestinationPack, TripLength } from '../types/destination'
import { isTripLength } from './storage'

/** "Any origin": show every origin the destination pack knows about. */
export const ANY_ORIGIN = 'ALL'
export const DEFAULT_FROM = 'HKG'
export const DEFAULT_TO = 'singapore'
export const DEFAULT_DAYS: TripLength = 7

/** A city that can be both a From and a To: its airport code plus its destination pack slug. */
export interface Hub {
  code: string
  slug: string
  name: string
}

export interface Trip {
  /** Origin IATA code (e.g. "HKG") or ANY_ORIGIN. */
  from: string
  /** Destination pack slug. */
  to: string
  days: TripLength
}

/** Hubs in picker order, derived from the packs (each pack's destination airport is its hub code). */
export function hubsFromPacks(entries: { slug: string; name: string }[], getPack: (slug: string) => DestinationPack | undefined): Hub[] {
  const out: Hub[] = []
  for (const e of entries) {
    const p = getPack(e.slug)
    if (p && !out.some((h) => h.code === p.flights.destinationAirport)) out.push({ code: p.flights.destinationAirport, slug: e.slug, name: e.name })
  }
  return out
}

const bySlug = (hubs: Hub[], slug: string) => hubs.find((h) => h.slug === slug)
const byCode = (hubs: Hub[], code: string) => hubs.find((h) => h.code === code)

export function isOrigin(hubs: Hub[], v: unknown): v is string {
  return typeof v === 'string' && (v === ANY_ORIGIN || !!byCode(hubs, v))
}

/**
 * The "home" origin for a destination: HKG, or SYD when going to Hong Kong.
 * Falls back to the first hub that isn't the destination.
 */
export function homeOriginFor(hubs: Hub[], toSlug: string): string {
  const toCode = bySlug(hubs, toSlug)?.code
  for (const c of [DEFAULT_FROM, 'SYD']) if (c !== toCode && byCode(hubs, c)) return c
  return hubs.find((h) => h.code !== toCode)?.code ?? ANY_ORIGIN
}

/** Make any partial/invalid trip valid: known destination, known origin, valid days, never From = To. */
export function normalizeTrip(hubs: Hub[], t: Partial<Trip>): Trip {
  const to = t.to && bySlug(hubs, t.to) ? t.to : bySlug(hubs, DEFAULT_TO) ? DEFAULT_TO : (hubs[0]?.slug ?? '')
  let from = isOrigin(hubs, t.from) ? t.from : homeOriginFor(hubs, to)
  if (from === bySlug(hubs, to)?.code) from = homeOriginFor(hubs, to)
  const days = isTripLength(t.days) ? t.days : DEFAULT_DAYS
  return { from, to, days }
}

/** Change the origin. Picking the destination's own city swaps From and To instead of landing on X→X. */
export function withFrom(hubs: Hub[], trip: Trip, from: string): Trip {
  if (!isOrigin(hubs, from) || from === trip.from) return trip
  if (from === bySlug(hubs, trip.to)?.code) {
    // Swap: the old origin becomes the destination (or the home hub if the old origin was "Any").
    const to = (byCode(hubs, trip.from) ?? byCode(hubs, homeOriginFor(hubs, trip.to)))?.slug
    return to ? { ...trip, from, to } : trip
  }
  return { ...trip, from }
}

/** Change the destination. Picking the origin's city swaps From and To. */
export function withTo(hubs: Hub[], trip: Trip, to: string): Trip {
  const hub = bySlug(hubs, to)
  if (!hub || to === trip.to) return trip
  if (hub.code === trip.from) return { ...trip, from: bySlug(hubs, trip.to)?.code ?? homeOriginFor(hubs, to), to }
  return { ...trip, to }
}

/** Swap From and To. With "Any origin", the destination becomes the origin and the home hub becomes the destination. */
export function swapTrip(hubs: Hub[], trip: Trip): Trip {
  const toHub = bySlug(hubs, trip.to)
  if (!toHub) return trip
  const fromHub = byCode(hubs, trip.from) ?? byCode(hubs, homeOriginFor(hubs, trip.to))
  if (!fromHub || fromHub.code === toHub.code) return trip
  return { ...trip, from: toHub.code, to: fromHub.slug }
}

/**
 * Parse "#/hkg/singapore/7" (also "#/hkg/singapore" and legacy "#/singapore/7").
 * Legacy hashes have no origin: assume HKG, or SYD when the destination is Hong Kong.
 * Unknown parts are dropped (the caller normalises).
 */
export function parseTripHash(hubs: Hub[], hash: string): Partial<Trip> {
  const parts = hash.replace(/^#?\/?/, '').split('/').filter(Boolean)
  const out: Partial<Trip> = {}
  if (!parts.length) return out
  const code = parts[0].toUpperCase()
  const daysAt = (i: number) => {
    const n = Number(parts[i])
    if (/^\d+$/.test(parts[i] ?? '') && isTripLength(n)) out.days = n
  }
  if (isOrigin(hubs, code) && parts.length >= 2 && !/^\d+$/.test(parts[1])) {
    out.from = code
    if (bySlug(hubs, parts[1])) out.to = parts[1]
    daysAt(2)
    return out
  }
  if (bySlug(hubs, parts[0])) {
    out.to = parts[0]
    out.from = homeOriginFor(hubs, parts[0])
  }
  daysAt(1)
  return out
}

export function formatTripHash(t: Trip): string {
  return `#/${t.from.toLowerCase()}/${t.to}/${t.days}`
}

/** Resolve the initial trip: URL hash wins, then storage, then defaults. Fields are merged then normalised. */
export function initialTrip(hubs: Hub[], fromHash: Partial<Trip>, stored: Partial<Trip> | undefined): Trip {
  return normalizeTrip(hubs, {
    to: fromHash.to ?? stored?.to,
    from: fromHash.from ?? stored?.from,
    days: fromHash.days ?? stored?.days,
  })
}

/**
 * The origin to show for a pack. "Any" stays "Any"; a selected origin the pack lacks falls back to HKG,
 * then to the first origin the pack has.
 */
export function effectiveOrigin(pack: DestinationPack, from: string): string {
  const codes = Object.keys(pack.flights.origins)
  if (from === ANY_ORIGIN || codes.includes(from)) return from
  if (codes.includes(DEFAULT_FROM)) return DEFAULT_FROM
  return codes[0] ?? ANY_ORIGIN
}

/** Origin codes to display for a pack given the effective origin. */
export function activeOrigins(pack: DestinationPack, origin: string): string[] {
  const codes = Object.keys(pack.flights.origins)
  return origin === ANY_ORIGIN ? codes : codes.filter((c) => c === origin)
}

/**
 * True when the trip has no route to show: a specific origin the pack has no routes from (e.g. CDG → Singapore,
 * HKG → Paris), or "Any origin" for a pack with no origins at all (Paris). The Flights tab then says
 * "No verified route yet" instead of substituting routes from another origin. Never true for the 20 hub pairs.
 */
export function noVerifiedRoute(pack: DestinationPack, from: string): boolean {
  if (from === ANY_ORIGIN) return Object.values(pack.flights.origins).every((o) => o.routes.length === 0)
  return !pack.flights.origins[from]?.routes.length
}

/**
 * The pack whose airport guide to show: the origin city's pack if it has one (departing CDG), otherwise the
 * destination pack if it has one (going to Paris). Undefined for every trip among the five hubs.
 */
export function airportGuidePackFor(
  hubs: Hub[],
  trip: Trip,
  getPack: (slug: string) => DestinationPack | undefined,
): DestinationPack | undefined {
  const fromSlug = byCode(hubs, trip.from)?.slug
  const fromPack = fromSlug ? getPack(fromSlug) : undefined
  if (fromPack?.airportGuide) return fromPack
  const toPack = getPack(trip.to)
  return toPack?.airportGuide ? toPack : undefined
}
