import { describe, expect, it } from 'vitest'
import { formatDistance, formatWalk, googleMapsUrl, haversineKm, makeProjector, walkMinutes } from '../src/lib/geo'

describe('haversineKm', () => {
  it('is zero for the same point', () => {
    expect(haversineKm({ lat: 1.29, lng: 103.84 }, { lat: 1.29, lng: 103.84 })).toBe(0)
  })
  it('matches a known distance (HKG ↔ SIN airports ≈ 2,580 km)', () => {
    const hkg = { lat: 22.308, lng: 113.9185 }
    const sin = { lat: 1.3644, lng: 103.9915 }
    expect(haversineKm(hkg, sin)).toBeGreaterThan(2550)
    expect(haversineKm(hkg, sin)).toBeLessThan(2610)
  })
  it('1° of latitude ≈ 111.2 km', () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111.2, 1)
  })
  it('is symmetric', () => {
    const a = { lat: 1.2903, lng: 103.8377 }
    const b = { lat: 1.3053, lng: 103.9047 }
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 10)
  })
})

describe('walkMinutes', () => {
  it('applies the 1.3 detour factor at 4.8 km/h', () => {
    // 1 km × 1.3 = 1.3 km ÷ 4.8 km/h = 16.25 min → 17
    expect(walkMinutes(1)).toBe(17)
    // 4.8 / 1.3 km straight line = exactly 60 minutes
    expect(walkMinutes(4.8 / 1.3)).toBe(60)
  })
  it('is 0 for zero/negative distance and rounds up tiny distances', () => {
    expect(walkMinutes(0)).toBe(0)
    expect(walkMinutes(-1)).toBe(0)
    expect(walkMinutes(0.01)).toBe(1)
  })
  it('formats nicely', () => {
    expect(formatWalk(17)).toBe('≈ 17 min walk')
    expect(formatWalk(60)).toBe('≈ 1h walk')
    expect(formatWalk(75)).toBe('≈ 1h 15m walk')
    expect(formatDistance(0.432)).toBe('430 m')
    expect(formatDistance(2.345)).toBe('2.3 km')
    expect(formatDistance(12.6)).toBe('13 km')
  })
})

describe('makeProjector', () => {
  it('maps bounds corners inside the box, north up', () => {
    const p = makeProjector({ south: 1.2, west: 103.8, north: 1.4, east: 104 }, 1000, 1000, 0)
    const nw = p({ lat: 1.4, lng: 103.8 })
    const se = p({ lat: 1.2, lng: 104 })
    expect(nw.y).toBeLessThan(se.y)
    expect(nw.x).toBeLessThan(se.x)
    for (const v of [nw.x, nw.y, se.x, se.y]) {
      expect(v).toBeGreaterThanOrEqual(-1e-9)
      expect(v).toBeLessThanOrEqual(1000 + 1e-9)
    }
  })
})

describe('googleMapsUrl', () => {
  it('uses name + lat,lng', () => {
    const url = googleMapsUrl({ name: 'Nylon Coffee', lat: 1.2771, lng: 103.8396 })
    expect(url).toBe('https://www.google.com/maps/search/?api=1&query=Nylon%20Coffee%201.2771%2C103.8396')
  })
  it('adds query_place_id when present', () => {
    expect(googleMapsUrl({ name: 'X', lat: 1, lng: 2, placeId: 'abc' })).toContain('&query_place_id=abc')
  })
})
