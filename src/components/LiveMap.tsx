import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Hotel, Place } from '../types/destination'
import { CATEGORY_COLOR } from '../lib/labels'
import { hasCleanEating } from '../lib/filters'

// OpenStreetMap standard tiles (no API key). CARTO basemaps now require an API key, which v1 avoids.
// Tiles are softened with a CSS filter (.atlas-tiles in index.css) to fit the paper palette.
// Swap TILE_URL for another keyless provider if needed; keep the attribution accurate.
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

export interface LiveMapProps {
  places: { item: Place; km: number }[]
  homeBase: Hotel
  center: { lat: number; lng: number }
  zoom: number
  selectedId: string | null
  highlightClean: boolean
  onSelect: (id: string) => void
  onTilesFailed: () => void
}

/**
 * Leaflet map using circleMarkers + a divIcon for the Home Base, so no default marker images
 * are needed (avoids the classic Vite/Leaflet icon path problem). Tile errors are handled:
 * after repeated failures with no successful tile, we call onTilesFailed() and the parent
 * swaps to the offline schematic.
 */
export default function LiveMap({ places, homeBase, center, zoom, selectedId, highlightClean, onSelect, onTilesFailed }: LiveMapProps) {
  const el = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const cb = useRef({ onSelect, onTilesFailed })
  cb.current = { onSelect, onTilesFailed }

  useEffect(() => {
    if (!el.current) return
    // No initial view: the layers effect below fits the pins first, so no tiles are requested
    // for a throwaway view (avoids aborted tile requests).
    const map = L.map(el.current, { zoomControl: true, attributionControl: true })
    let loaded = 0
    let errors = 0
    let failed = false
    const tiles = L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19, className: 'atlas-tiles' })
    tiles.on('tileload', () => {
      loaded++
    })
    tiles.on('tileerror', () => {
      errors++
      if (!failed && loaded === 0 && errors >= 3) {
        failed = true
        tiles.remove() // stop requesting more tiles
        cb.current.onTilesFailed()
      }
    })
    tiles.addTo(map)
    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
    // Map is created once per mount; view updates are handled below.
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer) return
    layer.clearLayers()
    for (const { item: p, km } of places) {
      const clean = highlightClean && hasCleanEating(p)
      const selected = p.id === selectedId
      const m = L.circleMarker([p.lat, p.lng], {
        radius: selected ? 11 : 8,
        color: clean ? '#3d7a4f' : '#fbf8f2',
        weight: clean || selected ? 3 : 2,
        fillColor: CATEGORY_COLOR[p.category],
        fillOpacity: 0.95,
      })
      m.bindTooltip(`${p.name} · ${km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km'}`, { direction: 'top', offset: [0, -6] })
      m.on('click', () => cb.current.onSelect(p.id))
      m.addTo(layer)
    }
    const home = L.marker([homeBase.lat, homeBase.lng], {
      icon: L.divIcon({ className: '', html: '<div class="home-marker" aria-label="Home Base">⌂</div>', iconSize: [30, 30], iconAnchor: [15, 15] }),
      zIndexOffset: 1000,
      keyboard: true,
      title: `Home Base: ${homeBase.name}`,
    })
    home.on('click', () => cb.current.onSelect(homeBase.id))
    home.addTo(layer)

    const near = places.filter((p) => p.km <= 6).map((p) => L.latLng(p.item.lat, p.item.lng))
    if (near.length) {
      map.fitBounds(L.latLngBounds([...near, L.latLng(homeBase.lat, homeBase.lng)]), { padding: [28, 28], maxZoom: 16 })
    } else {
      map.setView([center.lat, center.lng], zoom)
    }
  }, [places, homeBase, selectedId, highlightClean, center, zoom])

  return <div ref={el} className="h-full w-full" role="application" aria-label="Interactive map" />
}
