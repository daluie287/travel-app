/**
 * TypeScript mirror of destinations/schema.json (schemaVersion 1).
 * Keep the two in sync: if you change the schema, change this file too.
 */

export type ISODate = string // YYYY-MM-DD

/** Every pack, and every item inside it, carries verification metadata. */
export interface Verifiable {
  verified: boolean
  verifiedAt?: ISODate
  sources?: string[]
}

export interface LatLng {
  lat: number
  lng: number
}

export interface Bounds {
  south: number
  west: number
  north: number
  east: number
}

export interface Neighbourhood extends Verifiable {
  id: string
  name: string
  center: LatLng
  blurb: string
}

export interface MapConfig {
  center: LatLng
  zoom: number
  bounds: Bounds
  neighbourhoods: Neighbourhood[]
}

export const CABINS = ['first', 'business', 'premium-economy', 'economy'] as const
export type Cabin = (typeof CABINS)[number]

export interface Route extends Verifiable {
  id: string
  /** IATA airline codes, marketing carrier first, e.g. ["QF"] or ["CX"]. */
  carriers: string[]
  /** IATA airport codes in order, origin first and destination last. */
  path: string[]
  flightNumbers?: string[]
  cabin: Cabin
  /** Human-readable typical block time, e.g. "3h 50m" or "≈ 11h incl. connection". */
  duration: string
  frequency?: string
  awardNotes?: string
  statusEarnNote?: string
  notes?: string
  /** Optional ordering hint; lower is better. */
  rank?: number
}

export const ACCESS_BASES = ['first', 'emerald', 'business', 'centurion', 'priority-pass', 'other'] as const
export type AccessBasis = (typeof ACCESS_BASES)[number]

export interface Lounge extends Verifiable {
  id: string
  name: string
  /** IATA airport code. */
  airport: string
  terminal?: string
  location?: string
  operator?: string
  accessBasis: AccessBasis
  accessNote?: string
  notes?: string
}

export interface OriginLounges {
  departure: Lounge[]
  transit: Lounge[]
  arrival: Lounge[]
}

export interface Origin {
  label: string
  routes: Route[]
  lounges: OriginLounges
}

export interface Flights {
  /** Destination airport IATA code, e.g. "SIN". */
  destinationAirport: string
  /** Keyed by origin IATA hub code (HKG, SIN, JFK, SFO, SYD); never the destination airport itself. */
  origins: Record<string, Origin>
  /** Lounges at the destination airport, shared by every origin (arrival and return departure). */
  arrivalLounges: Lounge[]
  /** Amex Platinum fallback options (Centurion, Priority Pass). Always shown as fallback. */
  amexFallback: Lounge[]
  notes?: string
}

export const HOTEL_PROGRAMS = ['ihg-diamond-ambassador', 'amex-fhr', 'amex-thc', 'independent'] as const
export type HotelProgram = (typeof HOTEL_PROGRAMS)[number]

export interface Hotel extends Verifiable {
  id: string
  name: string
  brand?: string
  program: HotelProgram
  neighbourhoodId: string
  lat: number
  lng: number
  address?: string
  priceLevel?: 1 | 2 | 3 | 4
  /** IHG Diamond Ambassador perks summary (generalised; subject to IHG terms). */
  diamondPerks?: string[]
  /** Amex FHR / THC benefits summary. */
  amexBenefits?: string[]
  /** If set, show a "<value> corporate rate check" reminder, e.g. "Deloitte". */
  corporateRateCheck?: string
  notes?: string
  googleMapsQuery?: string
  placeId?: string
}

export const PLACE_CATEGORIES = ['restaurant', 'wine-bar', 'coffee', 'gym-pool', 'activity'] as const
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number]

export const PLACE_TAGS = [
  'michelin-1star',
  'new-michelin',
  'local-traditional',
  'bib-gourmand',
  'hawker',
  'natural-wine',
  'old-world',
  'by-the-glass',
  'cocktails',
  'specialty-coffee',
  'roastery',
  'breakfast',
  'gym',
  'pool',
  'run-route',
  'outdoor',
  'culture',
  'museum',
  'heritage',
  'shopping',
  'view',
  'reservation-needed',
  'walk-in',
  'late-night',
  'family-run',
] as const
export type PlaceTag = (typeof PLACE_TAGS)[number]

export interface Place extends Verifiable {
  id: string
  name: string
  category: PlaceCategory
  tags: PlaceTag[]
  neighbourhoodId: string
  lat: number
  lng: number
  description: string
  priceLevel?: 1 | 2 | 3 | 4
  cleanEating?: { highlights: string[] }
  sommelierNotes?: string
  loyaltyNotes?: string
  hours?: string
  googleMapsQuery?: string
  placeId?: string
}

export const PRIORITY_TIERS = ['core', 'recommended', 'optional'] as const
export type PriorityTier = (typeof PRIORITY_TIERS)[number]

export const BLOCK_KINDS = ['arrival', 'standard', 'departure'] as const
export type BlockKind = (typeof BLOCK_KINDS)[number]

export const SLOTS = ['morning', 'afternoon', 'evening'] as const
export type SlotName = (typeof SLOTS)[number]

export interface SlotItem {
  /** Free text describing what to do. */
  text: string
  /** Optional reference to a place id or hotel id in this pack. */
  ref?: string
  /** true = link to the traveller's selected Home Base instead of a fixed hotel. */
  homeBase?: boolean
}

export interface ItineraryBlock extends Verifiable {
  id: string
  title: string
  kind: BlockKind
  priority: PriorityTier
  /** Narrative ordering (lower first). Defaults to array position. */
  order?: number
  summary?: string
  slots: Partial<Record<SlotName, SlotItem[]>>
}

export interface Tip extends Verifiable {
  id: string
  title: string
  body: string
}

export const TRIP_LENGTHS = [3, 5, 7, 10] as const
export type TripLength = (typeof TRIP_LENGTHS)[number]

export interface DestinationPack extends Verifiable {
  $schema?: string
  schemaVersion: 1
  slug: string
  name: string
  country: string
  timezone: string
  currency: string
  summary: string
  recommendedDays: TripLength
  map: MapConfig
  flights: Flights
  hotels: Hotel[]
  defaultHomeBaseId: string
  places: Place[]
  itinerary: { blocks: ItineraryBlock[] }
  tips: Tip[]
}

export interface DestinationIndexEntry {
  slug: string
  name: string
  country: string
  file: string
}

export interface DestinationIndex {
  destinations: DestinationIndexEntry[]
}
