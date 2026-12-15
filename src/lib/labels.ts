import type { AccessBasis, Cabin, DestinationPack, HotelProgram, PlaceCategory, PlaceTag, PriorityTier, Verifiable } from '../types/destination'

export const CATEGORY_LABEL: Record<PlaceCategory, string> = {
  restaurant: 'Restaurants',
  'wine-bar': 'Wine Bars',
  coffee: 'Coffee',
  'gym-pool': 'Gyms & Pools',
  activity: 'Things to Do',
}

export const CATEGORY_SINGULAR: Record<PlaceCategory, string> = {
  restaurant: 'Restaurant',
  'wine-bar': 'Wine bar',
  coffee: 'Coffee',
  'gym-pool': 'Gym / pool',
  activity: 'Thing to do',
}

/** Marker colours per category (muted, editorial). */
export const CATEGORY_COLOR: Record<PlaceCategory, string> = {
  restaurant: '#b4532a',
  'wine-bar': '#7a2e47',
  coffee: '#6b4f2c',
  'gym-pool': '#2f6f73',
  activity: '#4a5a2a',
}

export const TAG_LABEL: Record<PlaceTag, string> = {
  'michelin-1star': 'Michelin ★',
  'new-michelin': 'Newly starred',
  'local-traditional': 'Local & traditional',
  'bib-gourmand': 'Bib Gourmand',
  hawker: 'Hawker',
  'natural-wine': 'Natural wine',
  'old-world': 'Old World',
  'by-the-glass': 'By the glass',
  cocktails: 'Cocktails',
  'specialty-coffee': 'Specialty coffee',
  roastery: 'Roastery',
  breakfast: 'Breakfast',
  gym: 'Gym',
  pool: 'Pool',
  'run-route': 'Run route',
  outdoor: 'Outdoor',
  culture: 'Culture',
  museum: 'Museum',
  heritage: 'Heritage',
  shopping: 'Shopping',
  view: 'View',
  'reservation-needed': 'Book ahead',
  'walk-in': 'Walk-in',
  'late-night': 'Late',
  'family-run': 'Family-run',
}

export const PROGRAM_LABEL: Record<HotelProgram, string> = {
  'ihg-diamond-ambassador': 'IHG Diamond Ambassador',
  'amex-fhr': 'Amex FHR',
  'amex-thc': 'Amex The Hotel Collection',
  independent: 'Independent',
  'other-chain': 'Other chain',
}

export const ACCESS_LABEL: Record<AccessBasis, string> = {
  first: 'First lounge',
  emerald: 'Emerald',
  business: 'Business',
  centurion: 'Amex Centurion',
  'priority-pass': 'Priority Pass',
  other: 'Other',
}

export const CABIN_LABEL: Record<Cabin, string> = {
  first: 'First',
  business: 'Business',
  'premium-economy': 'Premium Economy',
  economy: 'Economy',
}

export const TIER_LABEL: Record<PriorityTier, string> = { core: 'Core', recommended: 'Recommended', optional: 'Optional' }

export function verifiedLabel(v: Verifiable): string {
  if (!v.verified) return 'Draft — unverified'
  return v.verifiedAt ? `Verified ${formatDate(v.verifiedAt)}` : 'Verified'
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  if (!y || !m || !d) return iso
  return `${d} ${months[m - 1]} ${y}`
}

export function priceLabel(level?: number): string {
  return level ? '$'.repeat(level) : ''
}

/** "7 days", with " (recommended)" only when the pack has an itinerary to recommend a length for. */
export function dayOptionLabel(pack: Pick<DestinationPack, 'recommendedDays' | 'itinerary'>, n: number): string {
  return `${n} days${n === pack.recommendedDays && pack.itinerary.blocks.length > 0 ? ' (recommended)' : ''}`
}
