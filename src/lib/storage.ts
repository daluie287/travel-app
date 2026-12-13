/**
 * Small, defensive localStorage helpers. All keys are namespaced with `atlas:v1:`.
 * Every function tolerates a missing/broken storage (private mode, quota, SSR, tests).
 */
import { TRIP_LENGTHS, type TripLength } from '../types/destination'

export const NS = 'atlas:v1:'

export interface KV {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function defaultStore(): KV | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined
  } catch {
    return undefined
  }
}

export function readJson<T>(key: string, fallback: T, store: KV | undefined = defaultStore()): T {
  if (!store) return fallback
  try {
    const raw = store.getItem(NS + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

/** Returns false when the value could not be persisted (no storage, quota, private mode). */
export function writeJson(key: string, value: unknown, store: KV | undefined = defaultStore()): boolean {
  if (!store) return false
  try {
    store.setItem(NS + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function removeKey(key: string, store: KV | undefined = defaultStore()): void {
  try {
    store?.removeItem(NS + key)
  } catch {
    /* ignore */
  }
}

export const keys = {
  selection: () => 'selection',
  homeBase: (slug: string) => `homebase:${slug}`,
  checked: (slug: string, days: number) => `checked:${slug}:${days}`,
  notes: (slug: string) => `notes:${slug}`,
}

export function isTripLength(n: unknown): n is TripLength {
  return typeof n === 'number' && (TRIP_LENGTHS as readonly number[]).includes(n)
}

/** Persisted From → To selection. Every field is optional; callers normalise (see src/lib/trip.ts). */
export interface StoredTrip {
  from?: string
  to?: string
  days?: TripLength
}

/**
 * Load the saved trip, tolerating corrupted values and the v1 `{ slug, days }` shape.
 * Returns undefined when nothing usable is stored.
 */
export function loadSelection(store?: KV): StoredTrip | undefined {
  const s = readJson<unknown>(keys.selection(), null, store ?? defaultStore())
  if (!s || typeof s !== 'object' || Array.isArray(s)) return undefined
  const r = s as Record<string, unknown>
  const out: StoredTrip = {}
  const to = typeof r.to === 'string' ? r.to : r.slug
  if (typeof to === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(to)) out.to = to
  if (typeof r.from === 'string' && /^([A-Z]{3}|ALL)$/.test(r.from)) out.from = r.from
  if (isTripLength(r.days)) out.days = r.days
  return Object.keys(out).length ? out : undefined
}

export function saveSelection(sel: { from: string; to: string; days: TripLength }, store?: KV): void {
  writeJson(keys.selection(), { from: sel.from, to: sel.to, days: sel.days }, store ?? defaultStore())
}

export function loadHomeBase(slug: string, store?: KV): string | undefined {
  const v = readJson<string | null>(keys.homeBase(slug), null, store ?? defaultStore())
  return typeof v === 'string' ? v : undefined
}

export function saveHomeBase(slug: string, hotelId: string, store?: KV): void {
  writeJson(keys.homeBase(slug), hotelId, store ?? defaultStore())
}

export function loadChecked(slug: string, days: number, store?: KV): Record<string, boolean> {
  const v = readJson<Record<string, boolean> | null>(keys.checked(slug, days), null, store ?? defaultStore())
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
}

export function saveChecked(slug: string, days: number, checked: Record<string, boolean>, store?: KV): void {
  // Store only true values to keep it small.
  const compact = Object.fromEntries(Object.entries(checked).filter(([, v]) => v))
  writeJson(keys.checked(slug, days), compact, store ?? defaultStore())
}

export function loadNotes(slug: string, store?: KV): string {
  const v = readJson<string | null>(keys.notes(slug), null, store ?? defaultStore())
  return typeof v === 'string' ? v : ''
}

export function saveNotes(slug: string, text: string, store?: KV): boolean {
  return writeJson(keys.notes(slug), text, store ?? defaultStore())
}

/** In-memory KV for tests. */
export function memoryStore(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k)! : null),
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
  }
}
