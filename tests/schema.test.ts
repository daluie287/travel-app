import { describe, expect, it } from 'vitest'
import { compileSchema, isPackFile, referentialErrors, validateIndex, validatePack } from '../scripts/validate-core.mjs'
import schema from '../destinations/schema.json'
import singapore from '../destinations/singapore.json'
import template from '../destinations/_template.json'
import index from '../destinations/index.json'

const validate = compileSchema(schema)
const clone = <T,>(x: T): T => structuredClone(x)

describe('destination schema', () => {
  it('singapore.json is valid', () => {
    expect(validatePack(singapore, validate, 'singapore')).toEqual([])
  })
  it('_template.json is schema-valid (starting point for new packs)', () => {
    expect(validatePack(template, validate)).toEqual([])
  })
  it('every item in the seed pack is marked unverified', () => {
    const json = JSON.stringify(singapore)
    expect(json).not.toContain('"verified":true')
  })
  it('rejects unknown properties, bad enums and missing required fields', () => {
    const a = clone(singapore) as Record<string, unknown>
    a.extra = 1
    expect(validatePack(a, validate).join('\n')).toMatch(/unknown property "extra"/)

    const b = clone(singapore)
    ;(b.places[0] as { category: string }).category = 'bar'
    expect(validatePack(b, validate).join('\n')).toMatch(/\/places\/0\/category must be one of/)

    const c = clone(singapore) as Record<string, unknown>
    delete c.verified
    expect(validatePack(c, validate).join('\n')).toMatch(/verified/)

    const d = clone(singapore)
    ;(d.places[0] as { tags: string[] }).tags = ['michelin-3star']
    expect(validatePack(d, validate).length).toBeGreaterThan(0)
  })
  it('referential checks catch broken ids, refs, bounds and home base', () => {
    const a = clone(singapore)
    a.defaultHomeBaseId = 'nope'
    expect(referentialErrors(a).join('\n')).toMatch(/defaultHomeBaseId "nope"/)

    const b = clone(singapore)
    b.places[1].id = b.places[0].id
    expect(referentialErrors(b).join('\n')).toMatch(/duplicate id/)

    const c = clone(singapore)
    ;(c.itinerary.blocks[0].slots as { afternoon: { text: string; ref?: string }[] }).afternoon[0].ref = 'ghost'
    expect(referentialErrors(c).join('\n')).toMatch(/unknown place\/hotel "ghost"/)

    const d = clone(singapore)
    d.places[0].lat = 35.6
    expect(referentialErrors(d).join('\n')).toMatch(/outside map.bounds/)

    const e = clone(singapore)
    e.places[0].neighbourhoodId = 'atlantis'
    expect(referentialErrors(e).join('\n')).toMatch(/unknown neighbourhoodId/)

    const f = clone(singapore)
    f.flights.amexFallback[0].accessBasis = 'emerald'
    expect(referentialErrors(f).join('\n')).toMatch(/amexFallback/)

    const g = clone(singapore)
    g.verified = true
    expect(referentialErrors(g).join('\n')).toMatch(/no verifiedAt/)
  })
  it('slug must match file name', () => {
    expect(validatePack(singapore, validate, 'tokyo').join('\n')).toMatch(/does not match file name/)
  })
  it('index.json matches the pack files', () => {
    const sgOnly = { destinations: index.destinations.filter((d) => d.slug === 'singapore') }
    expect(validateIndex(sgOnly, { 'singapore.json': singapore })).toEqual([])
    expect(validateIndex(index, {}).join('\n')).toMatch(/missing file/)
    expect(validateIndex({ destinations: [] }, { 'singapore.json': singapore }).join('\n')).toMatch(/not listed/)
  })
  it('rejects an empty index, empty slots and invalid time zones', () => {
    expect(validateIndex({ destinations: [] }, {}).join('\n')).toMatch(/at least one destination/)
    const a = clone(singapore)
    ;(a.itinerary.blocks[0] as { slots: Record<string, unknown[]> }).slots = { morning: [] }
    expect(validatePack(a, validate).join('\n')).toMatch(/must NOT have fewer than 1 items|fewer than 1/)
    const b = clone(singapore)
    b.timezone = 'Asia/Singapore junk'
    expect(validatePack(b, validate).length).toBeGreaterThan(0)
    const c = clone(singapore)
    c.timezone = 'Asia/Nowhere'
    expect(referentialErrors(c).join('\n')).toMatch(/not a valid IANA time zone/)
  })
  it('isPackFile skips schema, index and templates', () => {
    expect(isPackFile('singapore.json')).toBe(true)
    expect(isPackFile('schema.json')).toBe(false)
    expect(isPackFile('index.json')).toBe(false)
    expect(isPackFile('_template.json')).toBe(false)
    expect(isPackFile('README.md')).toBe(false)
  })
})
