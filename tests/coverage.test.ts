import { describe, expect, it } from 'vitest'
import { compileSchema, isPackFile, referentialErrors, validateIndex, validatePack } from '../scripts/validate-core.mjs'
import schema from '../destinations/schema.json'
import index from '../destinations/index.json'
import type { DestinationPack } from '../src/types/destination'

const modules = import.meta.glob<DestinationPack>('../destinations/*.json', { eager: true, import: 'default' })
const packs: Record<string, DestinationPack> = {}
for (const [path, pack] of Object.entries(modules)) {
  const file = path.split('/').pop()!
  if (isPackFile(file)) packs[file] = structuredClone(pack)
}
const validate = compileSchema(schema)

/** The five core hubs: every one must be a From and a To for every other. */
const HUBS = { HKG: 'hong-kong', SIN: 'singapore', JFK: 'new-york', SFO: 'san-francisco', SYD: 'sydney' } as const

describe('five-hub coverage', () => {
  it('every pack and index.json validate', () => {
    for (const [file, pack] of Object.entries(packs)) expect(validatePack(pack, validate, file.replace(/\.json$/, '')), file).toEqual([])
    expect(validateIndex(index, packs)).toEqual([])
  })
  it('index lists the five hubs in picker order (other destinations may be added)', () => {
    const slugs: string[] = Object.values(HUBS)
    expect(index.destinations.map((d) => d.slug).filter((s) => slugs.includes(s))).toEqual(slugs)
  })
  it('covers all 20 ordered From → To permutations with at least one route', () => {
    const pairs: string[] = []
    for (const [to, slug] of Object.entries(HUBS)) {
      const pack = packs[`${slug}.json`]
      expect(pack, slug).toBeDefined()
      expect(pack.flights.destinationAirport).toBe(to)
      for (const from of Object.keys(HUBS)) {
        if (from === to) continue
        const origin = pack.flights.origins[from]
        expect(origin, `${from}→${to}`).toBeDefined()
        expect(origin.routes.length, `${from}→${to} routes`).toBeGreaterThan(0)
        expect(origin.lounges.departure.length, `${from}→${to} departure lounges`).toBeGreaterThan(0)
        pairs.push(`${from}-${to}`)
      }
      expect(pack.flights.origins[to], `${to} must not be an origin of itself`).toBeUndefined()
      expect(pack.flights.amexFallback.length).toBeGreaterThan(0)
    }
    expect(new Set(pairs).size).toBe(20)
  })
  it('each pack has enough itinerary blocks for a 10-day trip', () => {
    for (const slug of Object.values(HUBS)) {
      const std = packs[`${slug}.json`].itinerary.blocks.filter((b) => b.kind === 'standard').length
      expect(std, slug).toBeGreaterThanOrEqual(8)
    }
  })
  it('rejects a pack whose origin is its own destination', () => {
    const p = structuredClone(packs['singapore.json'])
    p.flights.origins.SIN = p.flights.origins.HKG
    expect(referentialErrors(p).join('\n')).toMatch(/origins.SIN is the destination airport/)
  })
})
