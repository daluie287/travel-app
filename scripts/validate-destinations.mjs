#!/usr/bin/env node
// Validates every destinations/*.json pack against destinations/schema.json, plus referential checks
// and index.json consistency. Exits non-zero on any failure.
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileSchema, isPackFile, validateIndex, validatePack } from './validate-core.mjs'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'destinations')
const red = (s) => (process.stdout.isTTY ? `\x1b[31m${s}\x1b[0m` : s)
const green = (s) => (process.stdout.isTTY ? `\x1b[32m${s}\x1b[0m` : s)

function readJson(file) {
  try {
    return JSON.parse(readFileSync(join(dir, file), 'utf8'))
  } catch (err) {
    console.error(red(`✗ ${file}: cannot parse JSON — ${err.message}`))
    process.exitCode = 1
    return undefined
  }
}

const schema = readJson('schema.json')
const index = readJson('index.json')
if (!schema || !index) process.exit(1)

const validateFn = compileSchema(schema)
const packs = {}
let failed = 0

for (const file of readdirSync(dir).filter(isPackFile).sort()) {
  const pack = readJson(file)
  if (!pack) {
    failed++
    continue
  }
  packs[file] = pack
  const errors = validatePack(pack, validateFn, file.replace(/\.json$/, ''))
  if (errors.length) {
    failed++
    console.error(red(`✗ ${file} (${errors.length} problem${errors.length > 1 ? 's' : ''})`))
    for (const e of errors) console.error(`    - ${e}`)
  } else {
    const n = pack.places.length + pack.hotels.length
    console.log(green(`✓ ${file}`) + ` — ${pack.name}: ${pack.hotels.length} hotels, ${pack.places.length} places, ${pack.itinerary.blocks.length} itinerary blocks (${n} pins)${pack.verified ? '' : ' [draft — unverified]'}`)
  }
}

const indexErrors = validateIndex(index, packs)
if (indexErrors.length) {
  failed++
  console.error(red('✗ index.json'))
  for (const e of indexErrors) console.error(`    - ${e}`)
} else {
  console.log(green('✓ index.json') + ` — ${index.destinations.length} destination(s)`)
}

if (failed || process.exitCode) {
  console.error(red(`\nValidation failed.`))
  process.exit(1)
}
console.log(green('\nAll destination packs valid.'))
