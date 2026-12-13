import { describe, expect, it } from 'vitest'
import {
  NS, formatHash, loadChecked, loadHomeBase, loadNotes, loadSelection, memoryStore, parseHash, readJson,
  saveChecked, saveHomeBase, saveNotes, saveSelection, writeJson, type KV,
} from '../src/lib/storage'

describe('storage helpers', () => {
  it('round-trips JSON with namespacing', () => {
    const s = memoryStore()
    writeJson('x', { a: 1 }, s)
    expect(s.data.get(NS + 'x')).toBe('{"a":1}')
    expect(readJson('x', null, s)).toEqual({ a: 1 })
    expect(readJson('missing', 'fb', s)).toBe('fb')
  })
  it('returns fallback on corrupt JSON and on throwing storage', () => {
    const s = memoryStore()
    s.setItem(NS + 'bad', '{nope')
    expect(readJson('bad', 42, s)).toBe(42)
    const throwing: KV = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => {},
    }
    expect(readJson('x', 'fb', throwing)).toBe('fb')
    expect(() => writeJson('x', 1, throwing)).not.toThrow()
    expect(readJson('x', 'fb', undefined)).toBe('fb')
  })
  it('selection: validates trip length', () => {
    const s = memoryStore()
    expect(loadSelection(s)).toBeUndefined()
    saveSelection({ slug: 'singapore', days: 7 }, s)
    expect(loadSelection(s)).toEqual({ slug: 'singapore', days: 7 })
    writeJson('selection', { slug: 'singapore', days: 4 }, s)
    expect(loadSelection(s)).toBeUndefined()
  })
  it('home base is per destination', () => {
    const s = memoryStore()
    saveHomeBase('singapore', 'raffles', s)
    saveHomeBase('tokyo', 'ic-tokyo', s)
    expect(loadHomeBase('singapore', s)).toBe('raffles')
    expect(loadHomeBase('tokyo', s)).toBe('ic-tokyo')
    expect(loadHomeBase('paris', s)).toBeUndefined()
  })
  it('checklist is per destination + length and stores only checked items', () => {
    const s = memoryStore()
    saveChecked('singapore', 7, { a: true, b: false }, s)
    expect(loadChecked('singapore', 7, s)).toEqual({ a: true })
    expect(loadChecked('singapore', 5, s)).toEqual({})
    writeJson('checked:singapore:3', [1, 2], s)
    expect(loadChecked('singapore', 3, s)).toEqual({})
  })
  it('notes per destination', () => {
    const s = memoryStore()
    expect(loadNotes('singapore', s)).toBe('')
    saveNotes('singapore', 'QF1 ref ABC123', s)
    expect(loadNotes('singapore', s)).toBe('QF1 ref ABC123')
  })
  it('parses and formats the URL hash', () => {
    expect(parseHash('#/singapore/7')).toEqual({ slug: 'singapore', days: 7 })
    expect(parseHash('#/singapore/4')).toEqual({ slug: 'singapore' })
    expect(parseHash('')).toEqual({})
    expect(parseHash('#/Bad Slug/5')).toEqual({ days: 5 })
    expect(formatHash({ slug: 'singapore', days: 10 })).toBe('#/singapore/10')
    expect(parseHash(formatHash({ slug: 'kyoto', days: 3 }))).toEqual({ slug: 'kyoto', days: 3 })
  })
})
