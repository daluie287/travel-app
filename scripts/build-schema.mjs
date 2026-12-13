// One-off generator kept for maintainers: regenerates destinations/schema.json.
// Run: node scripts/build-schema.mjs
import { writeFileSync } from 'node:fs'

const id = { type: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$', description: 'kebab-case id, unique within the pack' }
const iata = { type: 'string', pattern: '^[A-Z0-9]{2,3}$' }
const airport = { type: 'string', pattern: '^[A-Z]{3}$' }
const text = { type: 'string', minLength: 1 }
const verifiedProps = {
  verified: { type: 'boolean', description: 'true only once a human/agent has checked this against sources' },
  verifiedAt: { type: 'string', format: 'date' },
  sources: { type: 'array', items: { type: 'string', format: 'uri' } },
}
const obj = (props, required, extra = {}) => ({
  type: 'object',
  additionalProperties: false,
  required: [...required, 'verified'].filter((v, i, a) => a.indexOf(v) === i),
  properties: { ...props, ...verifiedProps },
  ...extra,
})
const plain = (props, required) => ({ type: 'object', additionalProperties: false, required, properties: props })

const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://travel-atlas.local/destinations/schema.json',
  title: 'Travel Atlas destination pack',
  description: 'A self-contained, offline destination pack. See CLAUDE.md for conventions.',
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion', 'slug', 'name', 'country', 'timezone', 'currency', 'summary', 'recommendedDays',
    'verified', 'map', 'flights', 'hotels', 'defaultHomeBaseId', 'places', 'itinerary', 'tips',
  ],
  properties: {
    $schema: { type: 'string' },
    schemaVersion: { const: 1 },
    slug: id,
    name: text,
    country: text,
    timezone: { type: 'string', pattern: '^[A-Za-z_]+(/[A-Za-z0-9_+-]+)+$', description: 'IANA zone; also checked with Intl in validate-core' },
    currency: { type: 'string', pattern: '^[A-Z]{3}$' },
    summary: text,
    recommendedDays: { $ref: '#/$defs/tripLength' },
    ...verifiedProps,
    map: { $ref: '#/$defs/map' },
    flights: { $ref: '#/$defs/flights' },
    hotels: { type: 'array', minItems: 1, items: { $ref: '#/$defs/hotel' } },
    defaultHomeBaseId: id,
    places: { type: 'array', items: { $ref: '#/$defs/place' } },
    itinerary: plain({ blocks: { type: 'array', items: { $ref: '#/$defs/block' } } }, ['blocks']),
    tips: { type: 'array', items: { $ref: '#/$defs/tip' } },
  },
  $defs: {
    tripLength: { enum: [3, 5, 7, 10] },
    priceLevel: { enum: [1, 2, 3, 4] },
    latLng: plain({ lat: { type: 'number', minimum: -90, maximum: 90 }, lng: { type: 'number', minimum: -180, maximum: 180 } }, ['lat', 'lng']),
    bounds: plain(
      {
        south: { type: 'number', minimum: -90, maximum: 90 },
        west: { type: 'number', minimum: -180, maximum: 180 },
        north: { type: 'number', minimum: -90, maximum: 90 },
        east: { type: 'number', minimum: -180, maximum: 180 },
      },
      ['south', 'west', 'north', 'east'],
    ),
    neighbourhood: obj({ id, name: text, center: { $ref: '#/$defs/latLng' }, blurb: text }, ['id', 'name', 'center', 'blurb']),
    map: plain(
      {
        center: { $ref: '#/$defs/latLng' },
        zoom: { type: 'integer', minimum: 1, maximum: 19 },
        bounds: { $ref: '#/$defs/bounds' },
        neighbourhoods: { type: 'array', minItems: 1, items: { $ref: '#/$defs/neighbourhood' } },
      },
      ['center', 'zoom', 'bounds', 'neighbourhoods'],
    ),
    route: obj(
      {
        id,
        carriers: { type: 'array', minItems: 1, items: iata },
        path: { type: 'array', minItems: 2, items: airport },
        flightNumbers: { type: 'array', items: { type: 'string', pattern: '^[A-Z0-9]{2}\\s?\\d{1,4}$' } },
        cabin: { enum: ['first', 'business', 'premium-economy', 'economy'] },
        duration: text,
        frequency: text,
        awardNotes: text,
        statusEarnNote: text,
        notes: text,
        rank: { type: 'integer', minimum: 0 },
      },
      ['id', 'carriers', 'path', 'cabin', 'duration'],
    ),
    lounge: obj(
      {
        id,
        name: text,
        airport,
        terminal: text,
        location: text,
        operator: text,
        accessBasis: { enum: ['first', 'emerald', 'business', 'centurion', 'priority-pass', 'other'] },
        accessNote: text,
        notes: text,
      },
      ['id', 'name', 'airport', 'accessBasis'],
    ),
    lounges: { type: 'array', items: { $ref: '#/$defs/lounge' } },
    origin: plain(
      {
        label: text,
        routes: { type: 'array', items: { $ref: '#/$defs/route' } },
        lounges: plain(
          { departure: { $ref: '#/$defs/lounges' }, transit: { $ref: '#/$defs/lounges' }, arrival: { $ref: '#/$defs/lounges' } },
          ['departure', 'transit', 'arrival'],
        ),
      },
      ['label', 'routes', 'lounges'],
    ),
    flights: {
      ...plain(
        {
          destinationAirport: airport,
          origins: {
            type: 'object',
            minProperties: 1,
            description: 'Keyed by origin IATA hub code (e.g. HKG, SIN, JFK, SFO, SYD). Must not include the destination airport (checked in validate-core).',
            propertyNames: { pattern: '^[A-Z]{3}$' },
            additionalProperties: { $ref: '#/$defs/origin' },
          },
          arrivalLounges: { $ref: '#/$defs/lounges' },
          amexFallback: { $ref: '#/$defs/lounges' },
          notes: text,
        },
        ['destinationAirport', 'origins', 'arrivalLounges', 'amexFallback'],
      ),
    },
    hotel: obj(
      {
        id,
        name: text,
        brand: text,
        program: { enum: ['ihg-diamond-ambassador', 'amex-fhr', 'amex-thc', 'independent'] },
        neighbourhoodId: id,
        lat: { type: 'number' },
        lng: { type: 'number' },
        address: text,
        priceLevel: { $ref: '#/$defs/priceLevel' },
        diamondPerks: { type: 'array', items: text },
        amexBenefits: { type: 'array', items: text },
        corporateRateCheck: text,
        notes: text,
        googleMapsQuery: text,
        placeId: text,
      },
      ['id', 'name', 'program', 'neighbourhoodId', 'lat', 'lng'],
    ),
    place: obj(
      {
        id,
        name: text,
        category: { enum: ['restaurant', 'wine-bar', 'coffee', 'gym-pool', 'activity'] },
        tags: {
          type: 'array',
          uniqueItems: true,
          items: {
            enum: [
              'michelin-1star', 'new-michelin', 'local-traditional', 'bib-gourmand', 'hawker', 'natural-wine',
              'old-world', 'by-the-glass', 'cocktails', 'specialty-coffee', 'roastery', 'breakfast', 'gym', 'pool',
              'run-route', 'outdoor', 'culture', 'museum', 'heritage', 'shopping', 'view', 'reservation-needed',
              'walk-in', 'late-night', 'family-run',
            ],
          },
        },
        neighbourhoodId: id,
        lat: { type: 'number' },
        lng: { type: 'number' },
        description: text,
        priceLevel: { $ref: '#/$defs/priceLevel' },
        cleanEating: plain({ highlights: { type: 'array', minItems: 1, items: text } }, ['highlights']),
        sommelierNotes: text,
        loyaltyNotes: text,
        hours: text,
        googleMapsQuery: text,
        placeId: text,
      },
      ['id', 'name', 'category', 'tags', 'neighbourhoodId', 'lat', 'lng', 'description'],
    ),
    slotItem: plain(
      { text, ref: id, homeBase: { type: 'boolean', description: 'true = links to the traveller\'s selected Home Base (use instead of a hotel ref)' } },
      ['text'],
    ),
    slot: { type: 'array', minItems: 1, items: { $ref: '#/$defs/slotItem' } },
    block: obj(
      {
        id,
        title: text,
        kind: { enum: ['arrival', 'standard', 'departure'] },
        priority: { enum: ['core', 'recommended', 'optional'] },
        order: { type: 'integer', minimum: 0 },
        summary: text,
        slots: {
          ...plain({ morning: { $ref: '#/$defs/slot' }, afternoon: { $ref: '#/$defs/slot' }, evening: { $ref: '#/$defs/slot' } }, []),
          minProperties: 1,
        },
      },
      ['id', 'title', 'kind', 'priority', 'slots'],
    ),
    tip: obj({ id, title: text, body: text }, ['id', 'title', 'body']),
  },
}

writeFileSync(new URL('../destinations/schema.json', import.meta.url), JSON.stringify(schema, null, 2) + '\n')
console.log('wrote destinations/schema.json')
