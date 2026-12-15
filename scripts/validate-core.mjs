// Pure validation logic shared by scripts/validate-destinations.mjs (CLI) and the Vitest suite.
// No filesystem access here: callers pass parsed JSON in.
import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'

/** Files in destinations/ that are not packs. */
export const NON_PACK_FILES = new Set(['schema.json', 'index.json', '_template.json'])

export function isPackFile(file) {
  return file.endsWith('.json') && !NON_PACK_FILES.has(file) && !file.startsWith('_')
}

export function compileSchema(schema) {
  const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true })
  addFormats(ajv)
  return ajv.compile(schema)
}

function formatAjvError(e) {
  const where = e.instancePath || '(root)'
  let msg = e.message ?? 'is invalid'
  if (e.keyword === 'additionalProperties') msg = `has unknown property "${e.params.additionalProperty}"`
  if (e.keyword === 'enum') msg = `must be one of ${JSON.stringify(e.params.allowedValues)}`
  return `${where} ${msg}`
}

function inBounds(b, lat, lng) {
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east
}

/**
 * Referential checks the JSON Schema cannot express.
 * Assumes the pack is already schema-valid (callers should run the schema first).
 */
export function referentialErrors(pack) {
  const errors = []
  const seen = new Map()
  const addId = (id, where) => {
    if (seen.has(id)) errors.push(`duplicate id "${id}" at ${where} (first seen at ${seen.get(id)})`)
    else seen.set(id, where)
  }

  const nbIds = new Set()
  pack.map.neighbourhoods.forEach((n, i) => {
    addId(n.id, `map.neighbourhoods[${i}]`)
    nbIds.add(n.id)
  })

  const allLounges = []
  for (const [code, origin] of Object.entries(pack.flights.origins)) {
    if (code === pack.flights.destinationAirport)
      errors.push(`flights.origins.${code} is the destination airport itself (From and To must differ)`)
    origin.routes.forEach((r, i) => {
      const where = `flights.origins.${code}.routes[${i}]`
      addId(r.id, where)
      if (r.path[0] !== code) errors.push(`${where} path must start at origin ${code} (got ${r.path[0]})`)
      if (r.path[r.path.length - 1] !== pack.flights.destinationAirport)
        errors.push(`${where} path must end at ${pack.flights.destinationAirport} (got ${r.path[r.path.length - 1]})`)
    })
    for (const group of ['departure', 'transit', 'arrival']) {
      origin.lounges[group].forEach((l, i) => allLounges.push([l, `flights.origins.${code}.lounges.${group}[${i}]`]))
    }
  }
  pack.flights.arrivalLounges.forEach((l, i) => {
    allLounges.push([l, `flights.arrivalLounges[${i}]`])
    if (l.airport !== pack.flights.destinationAirport)
      errors.push(`flights.arrivalLounges[${i}] airport ${l.airport} is not the destination airport ${pack.flights.destinationAirport}`)
  })
  pack.flights.amexFallback.forEach((l, i) => {
    allLounges.push([l, `flights.amexFallback[${i}]`])
    if (l.accessBasis !== 'centurion' && l.accessBasis !== 'priority-pass')
      errors.push(`flights.amexFallback[${i}] accessBasis must be "centurion" or "priority-pass" (got "${l.accessBasis}")`)
  })
  // The same lounge may legitimately appear in several groups (e.g. departure for HKG, transit for SYD);
  // it must then be an identical object. Different objects with the same id are an error.
  const loungeById = new Map()
  for (const [l, where] of allLounges) {
    const prev = loungeById.get(l.id)
    if (!prev) {
      loungeById.set(l.id, [l, where])
      addId(l.id, where)
    } else if (JSON.stringify(prev[0]) !== JSON.stringify(l)) {
      errors.push(`lounge id "${l.id}" at ${where} differs from the lounge with the same id at ${prev[1]}`)
    }
  }

  if (!isValidTimeZone(pack.timezone)) errors.push(`timezone "${pack.timezone}" is not a valid IANA time zone`)

  const b = pack.map.bounds
  if (b.south >= b.north) errors.push('map.bounds south must be < north')
  if (b.west >= b.east) errors.push('map.bounds west must be < east')
  if (!inBounds(b, pack.map.center.lat, pack.map.center.lng)) errors.push('map.center is outside map.bounds')
  pack.map.neighbourhoods.forEach((n, i) => {
    if (!inBounds(b, n.center.lat, n.center.lng)) errors.push(`map.neighbourhoods[${i}] (${n.id}) center is outside map.bounds`)
  })

  const refIds = new Set()
  const checkLocated = (item, where) => {
    addId(item.id, where)
    refIds.add(item.id)
    if (!nbIds.has(item.neighbourhoodId)) errors.push(`${where} (${item.id}) unknown neighbourhoodId "${item.neighbourhoodId}"`)
    if (!inBounds(b, item.lat, item.lng)) errors.push(`${where} (${item.id}) lat/lng ${item.lat},${item.lng} is outside map.bounds`)
  }
  const hotelIds = new Set()
  pack.hotels.forEach((h, i) => {
    checkLocated(h, `hotels[${i}]`)
    hotelIds.add(h.id)
  })
  pack.places.forEach((p, i) => checkLocated(p, `places[${i}]`))

  if (!hotelIds.has(pack.defaultHomeBaseId)) errors.push(`defaultHomeBaseId "${pack.defaultHomeBaseId}" is not a hotel id`)

  pack.itinerary.blocks.forEach((blk, i) => {
    addId(blk.id, `itinerary.blocks[${i}]`)
    for (const [slot, items] of Object.entries(blk.slots)) {
      items.forEach((it, j) => {
        if (it.homeBase && it.ref) errors.push(`itinerary.blocks[${i}] (${blk.id}).slots.${slot}[${j}] must not set both homeBase and ref`)
        if (it.ref && !refIds.has(it.ref))
          errors.push(`itinerary.blocks[${i}] (${blk.id}).slots.${slot}[${j}] references unknown place/hotel "${it.ref}"`)
      })
    }
  })
  const kinds = pack.itinerary.blocks.map((x) => x.kind)
  if (kinds.filter((k) => k === 'arrival').length > 1) errors.push('itinerary: at most one arrival block')
  if (kinds.filter((k) => k === 'departure').length > 1) errors.push('itinerary: at most one departure block')

  pack.tips.forEach((t, i) => addId(t.id, `tips[${i}]`))

  const checkVerified = (item, where) => {
    if (item.verified && !item.verifiedAt) errors.push(`${where} is verified but has no verifiedAt date`)
    if (item.verified && !item.sources?.length) errors.push(`${where} is verified but has no sources`)
  }

  // Optional airport guide (airport-focused packs such as Paris CDG).
  const guide = pack.airportGuide
  const explained = (x) => typeof x === 'string' && x.trim().length > 0
  if (guide) {
    if (guide.airport !== pack.flights.destinationAirport)
      errors.push(`airportGuide.airport ${guide.airport} is not the pack's airport ${pack.flights.destinationAirport}`)
    checkVerified(guide, 'airportGuide')
    const pf = guide.personalFlight
    if (pf) {
      if (pf.from !== guide.airport) errors.push(`airportGuide.personalFlight.from ${pf.from} is not the guide airport ${guide.airport}`)
      if (pf.to === pf.from) errors.push('airportGuide.personalFlight.to must differ from personalFlight.from')
    }
    const guideLoungeIds = new Set((guide.lounges ?? []).map((l) => l.id))
    const guideItem = (it, where, sectionKind) => {
      addId(it.id, where)
      checkVerified(it, where)
      if (!it.verified && !explained(it.note)) errors.push(`${where} (${it.id}) is unverified but has no note saying what is unconfirmed`)
      if (it.flightSpecific && !pf) errors.push(`${where} (${it.id}) is flightSpecific but airportGuide has no personalFlight`)
      if (it.loungeId !== undefined) {
        if (sectionKind !== 'lounges') errors.push(`${where} (${it.id}) has loungeId but is not in the lounges section`)
        else if (!guideLoungeIds.has(it.loungeId)) errors.push(`${where} (${it.id}) loungeId "${it.loungeId}" is not an airportGuide lounge`)
      }
    }
    ;(guide.corrections ?? []).forEach((it, i) => guideItem(it, `airportGuide.corrections[${i}]`, undefined))
    ;(guide.lounges ?? []).forEach((l, i) => {
      const where = `airportGuide.lounges[${i}]`
      addId(l.id, where)
      checkVerified(l, where)
      if (l.airport !== guide.airport) errors.push(`${where} airport ${l.airport} is not the guide airport ${guide.airport}`)
      if (!l.verified && !explained(l.notes)) errors.push(`${where} (${l.id}) is unverified but has no notes saying what is unconfirmed`)
    })
    const kindCount = new Map()
    guide.sections.forEach((sec, i) => {
      addId(sec.id, `airportGuide.sections[${i}]`)
      kindCount.set(sec.kind, (kindCount.get(sec.kind) ?? 0) + 1)
      sec.items.forEach((it, j) => guideItem(it, `airportGuide.sections[${i}].items[${j}]`, sec.kind))
    })
    for (const [kind, n] of kindCount) if (n > 1) errors.push(`airportGuide.sections: kind "${kind}" appears ${n} times (each kind at most once)`)
    if (guide.leaveBy) {
      if (kindCount.get('check-in') !== 1) errors.push('airportGuide.leaveBy needs exactly one "check-in" section (the table renders after it)')
      if (!explained(guide.leaveBy.note)) errors.push('airportGuide.leaveBy is an estimate but has no note explaining it')
      if (!pf) errors.push('airportGuide.leaveBy needs airportGuide.personalFlight (it is flight-specific)')
    }
    if ((guide.lounges ?? []).length && kindCount.get('lounges') !== 1)
      errors.push('airportGuide.lounges needs exactly one "lounges" section (the lounges render inside it)')
    // Airport-guide packs: unverified hotels and rate quotes must explain themselves (hub packs are exempt).
    pack.hotels.forEach((h, i) => {
      if (!h.verified && !explained(h.notes)) errors.push(`hotels[${i}] (${h.id}) is unverified but has no notes saying what is unconfirmed`)
      if (h.rateQuote && !h.rateQuote.verified && !explained(h.rateQuote.note))
        errors.push(`hotels[${i}] (${h.id}).rateQuote is unverified but has no note`)
    })
  }
  pack.hotels.forEach((h) => h.rateQuote && checkVerified(h.rateQuote, `${h.id}.rateQuote`))
  checkVerified(pack, '(pack)')
  ;[...pack.hotels, ...pack.places, ...pack.map.neighbourhoods, ...pack.itinerary.blocks, ...pack.tips].forEach((x) =>
    checkVerified(x, x.id),
  )
  allLounges.forEach(([l, where]) => checkVerified(l, where))
  Object.values(pack.flights.origins).forEach((o) => o.routes.forEach((r) => checkVerified(r, r.id)))

  return errors
}

function isValidTimeZone(tz) {
  if (typeof tz !== 'string' || !tz.includes('/')) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** Validate one pack. `fileSlug` (file name without .json) is optional. Returns readable error strings. */
export function validatePack(pack, validateFn, fileSlug) {
  const ok = validateFn(pack)
  if (!ok) return (validateFn.errors ?? []).map(formatAjvError)
  const errors = referentialErrors(pack)
  if (fileSlug && pack.slug !== fileSlug) errors.push(`slug "${pack.slug}" does not match file name "${fileSlug}.json"`)
  return errors
}

/** Check destinations/index.json against the pack files present. `packs` maps file name -> parsed pack. */
export function validateIndex(index, packs) {
  const errors = []
  if (!index || !Array.isArray(index.destinations)) return ['index.json must be { "destinations": [...] }']
  if (index.destinations.length === 0) errors.push('index.json must list at least one destination')
  const listed = new Set()
  index.destinations.forEach((e, i) => {
    for (const k of ['slug', 'name', 'country', 'file']) {
      if (typeof e[k] !== 'string' || !e[k]) errors.push(`index.json destinations[${i}] missing "${k}"`)
    }
    const extra = Object.keys(e).filter((k) => !['slug', 'name', 'country', 'file'].includes(k))
    if (extra.length) errors.push(`index.json destinations[${i}] has unknown keys ${extra.join(', ')}`)
    if (listed.has(e.file)) errors.push(`index.json lists ${e.file} twice`)
    listed.add(e.file)
    const pack = packs[e.file]
    if (!pack) {
      errors.push(`index.json destinations[${i}] references missing file "${e.file}"`)
      return
    }
    if (pack.slug !== e.slug) errors.push(`index.json destinations[${i}] slug "${e.slug}" != pack slug "${pack.slug}"`)
    if (pack.name !== e.name) errors.push(`index.json destinations[${i}] name "${e.name}" != pack name "${pack.name}"`)
    if (pack.country !== e.country)
      errors.push(`index.json destinations[${i}] country "${e.country}" != pack country "${pack.country}"`)
  })
  for (const file of Object.keys(packs)) {
    if (!listed.has(file)) errors.push(`${file} exists but is not listed in index.json`)
  }
  return errors
}
