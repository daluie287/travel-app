import { describe, expect, it } from 'vitest'
import { selectItinerary } from '../src/lib/itinerary'
import type { ItineraryBlock } from '../src/types/destination'
import singapore from '../destinations/singapore.json'
import type { DestinationPack } from '../src/types/destination'

const b = (id: string, kind: ItineraryBlock['kind'], priority: ItineraryBlock['priority'], order?: number): ItineraryBlock => ({
  id,
  title: id,
  kind,
  priority,
  order,
  slots: { morning: [{ text: id }] },
  verified: false,
})

const blocks: ItineraryBlock[] = [
  b('arrive', 'arrival', 'core'),
  b('opt-a', 'standard', 'optional', 10),
  b('core-a', 'standard', 'core', 20),
  b('rec-a', 'standard', 'recommended', 30),
  b('core-b', 'standard', 'core', 40),
  b('rec-b', 'standard', 'recommended', 50),
  b('opt-b', 'standard', 'optional', 60),
  b('depart', 'departure', 'core'),
]
const ids = (days: number, bl = blocks) => selectItinerary(bl, days).map((d) => d.key)

describe('selectItinerary', () => {
  it('3 days: arrival, best core block, departure', () => {
    expect(ids(3)).toEqual(['arrive', 'core-a', 'depart'])
  })
  it('5 days: cores then top recommended, kept in narrative order', () => {
    expect(ids(5)).toEqual(['arrive', 'core-a', 'rec-a', 'core-b', 'depart'])
  })
  it('7 days: all core + recommended + first optional by order, in narrative order', () => {
    expect(ids(7)).toEqual(['arrive', 'opt-a', 'core-a', 'rec-a', 'core-b', 'rec-b', 'depart'])
  })
  it('10 days: pads with flex days before departure', () => {
    const plan = selectItinerary(blocks, 10)
    expect(plan.map((d) => d.key)).toEqual([
      'arrive', 'opt-a', 'core-a', 'rec-a', 'core-b', 'rec-b', 'opt-b', 'flex:1', 'flex:2', 'depart',
    ])
    expect(plan.map((d) => d.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(plan[7]).toMatchObject({ flex: true, title: 'Free day / flex' })
  })
  it('always returns exactly N days and is deterministic', () => {
    for (const n of [3, 5, 7, 10]) {
      expect(selectItinerary(blocks, n)).toHaveLength(n)
      expect(selectItinerary(blocks, n)).toEqual(selectItinerary(blocks, n))
    }
  })
  it('does not depend on input order beyond ties', () => {
    const shuffled = [...blocks].reverse()
    expect(ids(7, shuffled)).toEqual(ids(7))
  })
  it('falls back to array position when order is missing', () => {
    const bl = [b('x', 'standard', 'core'), b('y', 'standard', 'core'), b('z', 'standard', 'optional')]
    expect(ids(2, bl)).toEqual(['x', 'y'])
  })
  it('works with no arrival/departure blocks and with an empty pack', () => {
    expect(ids(3, [b('only', 'standard', 'core')])).toEqual(['only', 'flex:1', 'flex:2'])
    expect(ids(3, [])).toEqual(['flex:1', 'flex:2', 'flex:3'])
  })
  it('1-day trips skip departure', () => {
    expect(ids(1)).toEqual(['arrive'])
  })

  it('Singapore pack yields full plans for every trip length', () => {
    const pack = singapore as unknown as DestinationPack
    for (const n of [3, 5, 7, 10]) {
      const plan = selectItinerary(pack.itinerary.blocks, n)
      expect(plan).toHaveLength(n)
      expect(plan[0].key).toBe('day-arrival')
      expect(plan[n - 1].key).toBe('day-departure')
    }
    // the pack has enough blocks for 10 days without flex
    expect(selectItinerary(pack.itinerary.blocks, 10).some((d) => d.flex)).toBe(false)
    // shorter trips keep only core blocks first
    const three = selectItinerary(pack.itinerary.blocks, 3)
    expect(three[1].block?.priority).toBe('core')
  })
})
