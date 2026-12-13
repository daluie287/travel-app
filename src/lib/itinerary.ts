import type { ItineraryBlock, PriorityTier, SlotItem, SlotName } from '../types/destination'
import { SLOTS } from '../types/destination'

/**
 * Itinerary selection algorithm (deterministic):
 *
 * 1. The (single) `arrival` block, if present, is pinned to day 1.
 * 2. The (single) `departure` block, if present and days >= 2, is pinned to the last day.
 * 3. The remaining N = days - pinned slots are filled from `standard` blocks, ranked by
 *    priority tier (core → recommended → optional), then by `order` (a missing `order` falls back
 *    to the block's array position), then array position. Take the top N.
 * 4. The chosen standard blocks are then laid out in narrative order (`order`, then array position),
 *    so dropping an optional block never reshuffles the rest of the trip.
 * 5. If there are fewer standard blocks than N, the gap is padded with "Free day / flex" days,
 *    placed after the chosen standard days and before departure.
 *
 * The same input always yields the same output.
 */

export const TIER_RANK: Record<PriorityTier, number> = { core: 0, recommended: 1, optional: 2 }

export interface PlannedDay {
  day: number
  /** Stable key for persistence: block id or `flex:<n>` (colon is forbidden in ids, so no collisions). */
  key: string
  block?: ItineraryBlock
  flex: boolean
  title: string
}

interface Indexed {
  block: ItineraryBlock
  index: number
}

const narrativeKey = (x: Indexed) => x.block.order ?? x.index

export function selectItinerary(blocks: ItineraryBlock[], days: number): PlannedDay[] {
  if (!Number.isInteger(days) || days < 1) return []
  const indexed = blocks.map((block, index) => ({ block, index }))
  const arrival = indexed.find((x) => x.block.kind === 'arrival')
  const departure = days >= 2 ? indexed.find((x) => x.block.kind === 'departure') : undefined

  const slotsForStandard = days - (arrival ? 1 : 0) - (departure ? 1 : 0)
  const ranked = indexed
    .filter((x) => x.block.kind === 'standard')
    .sort(
      (a, b) =>
        TIER_RANK[a.block.priority] - TIER_RANK[b.block.priority] ||
        narrativeKey(a) - narrativeKey(b) ||
        a.index - b.index,
    )
  const chosen = ranked
    .slice(0, Math.max(0, slotsForStandard))
    .sort((a, b) => narrativeKey(a) - narrativeKey(b) || a.index - b.index)

  const result: Omit<PlannedDay, 'day'>[] = []
  if (arrival) result.push({ key: arrival.block.id, block: arrival.block, flex: false, title: arrival.block.title })
  for (const c of chosen) result.push({ key: c.block.id, block: c.block, flex: false, title: c.block.title })
  let flexN = 0
  while (result.length < days - (departure ? 1 : 0)) {
    flexN++
    result.push({ key: `flex:${flexN}`, flex: true, title: 'Free day / flex' })
  }
  if (departure) result.push({ key: departure.block.id, block: departure.block, flex: false, title: departure.block.title })

  return result.slice(0, days).map((d, i) => ({ ...d, day: i + 1 }))
}

/** Stable checkbox key for one slot item. */
export function itemKey(blockKey: string, slot: SlotName, index: number): string {
  return `${blockKey}:${slot}:${index}`
}

export function slotEntries(block: ItineraryBlock): [SlotName, SlotItem[]][] {
  return SLOTS.filter((s) => block.slots[s]?.length).map((s) => [s, block.slots[s]!])
}
