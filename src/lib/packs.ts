import type { DestinationIndex, DestinationIndexEntry, DestinationPack } from '../types/destination'
import indexJson from '../../destinations/index.json'

// Bundle every pack at build time so the app works fully offline.
// schema.json, index.json and _template.json are excluded.
const modules = import.meta.glob<DestinationPack>(['../../destinations/*.json', '!../../destinations/schema.json', '!../../destinations/index.json', '!../../destinations/_*.json'], {
  eager: true,
  import: 'default',
})

const byFile = new Map<string, DestinationPack>()
for (const [path, pack] of Object.entries(modules)) byFile.set(path.split('/').pop()!, pack)

const index = indexJson as DestinationIndex

/** Index entries that have a bundled pack, in index.json order. */
export const destinations: DestinationIndexEntry[] = index.destinations.filter((d) => byFile.has(d.file))

const bySlug = new Map<string, DestinationPack>()
for (const d of destinations) bySlug.set(d.slug, byFile.get(d.file)!)

export function getPack(slug: string): DestinationPack | undefined {
  return bySlug.get(slug)
}

export const defaultSlug = destinations[0]?.slug ?? ''
