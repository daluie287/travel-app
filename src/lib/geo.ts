import type { Bounds, LatLng } from '../types/destination'

const EARTH_RADIUS_KM = 6371.0088

/** Great-circle (straight-line) distance in km. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Street detour factor applied to straight-line distance. */
export const WALK_DETOUR_FACTOR = 1.3
/** Average walking pace. */
export const WALK_SPEED_KMH = 4.8

/** Estimated walking minutes: straight-line km × 1.3 at 4.8 km/h, rounded up to the next whole minute. */
export function walkMinutes(km: number): number {
  if (km <= 0) return 0
  return Math.ceil(((km * WALK_DETOUR_FACTOR) / WALK_SPEED_KMH) * 60)
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000 / 10) * 10} m`
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`
}

export function formatWalk(minutes: number): string {
  if (minutes < 60) return `≈ ${minutes} min walk`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `≈ ${h}h${m ? ` ${m}m` : ''} walk`
}

/**
 * Equirectangular projection of lat/lng into a width×height box covering `bounds`,
 * with longitude scaled by cos(mid-latitude) so shapes are not stretched.
 * Returns the projector plus the actual drawn size (aspect preserved, centred).
 */
export function makeProjector(bounds: Bounds, width: number, height: number, padding = 24) {
  const midLat = ((bounds.north + bounds.south) / 2) * (Math.PI / 180)
  const kx = Math.cos(midLat)
  const spanX = (bounds.east - bounds.west) * kx
  const spanY = bounds.north - bounds.south
  const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY)
  const offX = (width - spanX * scale) / 2
  const offY = (height - spanY * scale) / 2
  return (p: LatLng) => ({
    x: offX + (p.lng - bounds.west) * kx * scale,
    y: offY + (bounds.north - p.lat) * scale,
  })
}

export function googleMapsUrl(item: { name: string; lat: number; lng: number; placeId?: string; googleMapsQuery?: string }): string {
  const query = item.googleMapsQuery ?? `${item.name} ${item.lat},${item.lng}`
  const base = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
  return item.placeId ? `${base}&query_place_id=${encodeURIComponent(item.placeId)}` : base
}

type MaybeApproximate = { locationApproximate?: boolean }

/** Computed distances and walk times are shown only when neither end is an approximate map pin. */
export function distanceIsMeaningful(a: LatLng & MaybeApproximate, b: LatLng & MaybeApproximate): boolean {
  return !a.locationApproximate && !b.locationApproximate
}

/**
 * Google Maps link for an item, or undefined when the only thing to link would be approximate coordinates
 * (an approximate pin without a `googleMapsQuery` or `placeId`).
 */
export function mapsLinkFor(
  item: { name: string; lat: number; lng: number; placeId?: string; googleMapsQuery?: string } & MaybeApproximate,
): string | undefined {
  if (item.locationApproximate && !item.googleMapsQuery && !item.placeId) return undefined
  return googleMapsUrl(item)
}
