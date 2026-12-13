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

/** URLs this page actually needs: its shell plus its own same-origin scripts and stylesheets. */
function requiredAssets(scope: string): string[] {
  const urls = new Set<string>([new URL('index.html', scope).href])
  if (typeof document !== 'undefined') {
    document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src], link[rel="stylesheet"][href]').forEach((el) => {
      const u = new URL('src' in el && el.src ? el.src : (el as HTMLLinkElement).href, document.baseURI)
      if (u.origin === location.origin && u.href.startsWith(scope)) urls.add(u.origin + u.pathname)
    })
  }
  return [...urls]
}

/**
 * True only when this app's own service worker is active for its scope AND its Workbox precache
 * (named after that scope) holds the shell and every asset the current page loaded.
 * Precaches of other apps on the same origin (e.g. other GitHub Pages projects) don't count.
 */
export async function checkPrecache(): Promise<boolean> {
  if (typeof caches === 'undefined' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false
  try {
    const reg = await navigator.serviceWorker.getRegistration(new URL('./', document.baseURI).href)
    if (!reg?.active || reg.active.state !== 'activated') return false
    const appScope = new URL('./', document.baseURI).href
    if (reg.scope !== appScope) return false
    const name = (await caches.keys()).find((n) => n.includes('precache') && n.endsWith(reg.scope))
    if (!name) return false
    const cache = await caches.open(name)
    const cached = new Set((await cache.keys()).map((r) => {
      const u = new URL(r.url)
      return u.origin + u.pathname
    }))
    return requiredAssets(reg.scope).every((u) => cached.has(u))
  } catch {
    return false
  }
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
          const sw = reg?.installing ?? reg?.waiting
          sw?.addEventListener('statechange', () => void refreshCached())
          navigator.serviceWorker.ready.then(() => refreshCached())
        },
        onRegisterError: () => set({ cached: false }),
      })
    })
    .catch(() => set({ cached: false }))
}
