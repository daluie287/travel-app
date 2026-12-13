/**
 * Service worker registration (production only) and a tiny observable "offline ready" status
 * derived from the real Cache Storage contents, not just from registration success.
 */
type Listener = () => void

export interface OfflineState {
  /** navigator.onLine */
  online: boolean
  /** true when the precache exists and contains the app shell. */
  cached: boolean
  /** SW is supported and registration was attempted. */
  swSupported: boolean
}

let state: OfflineState = {
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  cached: false,
  swSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
}
const listeners = new Set<Listener>()

function set(patch: Partial<OfflineState>) {
  const next = { ...state, ...patch }
  if (next.online === state.online && next.cached === state.cached && next.swSupported === state.swSupported) return
  state = next
  listeners.forEach((l) => l())
}

export const offlineStore = {
  get: () => state,
  subscribe(l: Listener) {
    listeners.add(l)
    return () => void listeners.delete(l)
  },
}

/** Checks Cache Storage for a Workbox precache that holds index.html. */
export async function checkPrecache(): Promise<boolean> {
  if (typeof caches === 'undefined') return false
  try {
    const names = await caches.keys()
    for (const name of names.filter((n) => n.includes('precache'))) {
      const cache = await caches.open(name)
      const reqs = await cache.keys()
      if (reqs.some((r) => /index\.html(\?|$)/.test(r.url))) return true
    }
  } catch {
    /* ignore */
  }
  return false
}

async function refreshCached() {
  set({ cached: await checkPrecache() })
}

export function initPwa() {
  if (typeof window === 'undefined') return
  window.addEventListener('online', () => set({ online: true }))
  window.addEventListener('offline', () => set({ online: false }))

  if (!import.meta.env.PROD || !state.swSupported) return
  void refreshCached()
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      registerSW({
        immediate: true,
        onOfflineReady: () => void refreshCached(),
        onRegisteredSW: (_url, reg) => {
          void refreshCached()
          // Re-check once the SW finishes installing (precache populated).
          reg?.installing?.addEventListener('statechange', () => void refreshCached())
          navigator.serviceWorker.ready.then(() => refreshCached())
        },
        onRegisterError: () => set({ cached: false }),
      })
    })
    .catch(() => set({ cached: false }))
}
