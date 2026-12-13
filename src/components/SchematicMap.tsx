import { useEffect, useMemo, useRef, useState } from 'react'
import type { DestinationPack, Hotel, Place } from '../types/destination'
import { formatDistance, makeProjector } from '../lib/geo'
import { CATEGORY_COLOR } from '../lib/labels'
import { hasCleanEating } from '../lib/filters'

const W = 1000
const H = 720

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Offline schematic map: plain SVG, no network. Projects lat/lng into the pack bounds,
 * draws neighbourhood areas, the Home Base, filtered pins and distance labels.
 * Pan by dragging, zoom with the buttons (or wheel on desktop).
 */
export function SchematicMap({
  pack,
  places,
  homeBase,
  selectedId,
  highlightClean,
  onSelect,
}: {
  pack: DestinationPack
  places: { item: Place; km: number }[]
  homeBase: Hotel
  selectedId: string | null
  highlightClean: boolean
  onSelect: (id: string) => void
}) {
  const project = useMemo(() => makeProjector(pack.map.bounds, W, H, 20), [pack])
  const full: Box = { x: 0, y: 0, w: W, h: H }

  const nearbyBox = useMemo((): Box => {
    const pts = [homeBase, ...places.filter((p) => p.km <= 3).map((p) => p.item)].map(project)
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    let x0 = Math.min(...xs)
    let x1 = Math.max(...xs)
    let y0 = Math.min(...ys)
    let y1 = Math.max(...ys)
    const pad = 40
    x0 -= pad
    x1 += pad
    y0 -= pad
    y1 += pad
    // keep the SVG aspect ratio
    let w = Math.max(x1 - x0, 160)
    let h = Math.max(y1 - y0, 160 * (H / W))
    if (w / h > W / H) h = w * (H / W)
    else w = h * (W / H)
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    return { x: cx - w / 2, y: cy - h / 2, w, h }
  }, [places, homeBase, project])

  const [vb, setVb] = useState<Box | null>(null)
  const view = vb ?? nearbyBox
  const svgRef = useRef<SVGSVGElement>(null)
  // Track rendered width so markers/labels keep a constant on-screen pixel size at any zoom.
  const [pxWidth, setPxWidth] = useState(W)
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const update = () => setPxWidth(el.clientWidth || W)
    update()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : undefined
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])
  const k = view.w / pxWidth // SVG units per screen pixel
  const drag = useRef<{ x: number; y: number; box: Box; moved: boolean } | null>(null)
  const suppressClick = useRef(false)

  const zoom = (factor: number) => {
    const w = Math.min(W * 1.2, Math.max(60, view.w * factor))
    const h = w * (H / W)
    setVb({ x: view.x + (view.w - w) / 2, y: view.y + (view.h - h) / 2, w, h })
  }

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, box: view, moved: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    const svg = svgRef.current
    if (!d || !svg || !(e.buttons & 1)) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 6) return
    d.moved = true
    const s = d.box.w / svg.clientWidth
    setVb({ ...d.box, x: d.box.x - dx * s, y: d.box.y - dy * s })
  }
  const onPointerUp = () => {
    if (drag.current?.moved) {
      suppressClick.current = true
      setTimeout(() => (suppressClick.current = false), 0)
    }
    drag.current = null
  }
  const select = (id: string) => {
    if (!suppressClick.current) onSelect(id)
  }

  const home = project(homeBase)
  // 700 m neighbourhood radius and 1 km scale bar in projected units
  const unitsPerKm = project({ lat: pack.map.center.lat, lng: pack.map.center.lng + 1 / (111.32 * Math.cos((pack.map.center.lat * Math.PI) / 180)) }).x -
    project(pack.map.center).x
  const selected = places.find((p) => p.item.id === selectedId)

  const fs = 12 * k

  // Greedy label placement: nearest pins first; skip a distance label that would overlap
  // an already placed label or the Home Base. The selected pin always gets its label.
  const labelled = useMemo(() => {
    const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [
      { x0: home.x - 40 * k, y0: home.y - 14 * k, x1: home.x + 40 * k, y1: home.y + 32 * k },
    ]
    const out = new Set<string>()
    const order = [...places].sort((a, b) => Number(b.item.id === selectedId) - Number(a.item.id === selectedId) || a.km - b.km)
    for (const { item, km } of order) {
      const c = project(item)
      const text = item.id === selectedId ? `${item.name} · ${formatDistance(km)}` : formatDistance(km)
      const box = { x0: c.x + 8 * k, y0: c.y - 7 * k, x1: c.x + (12 + text.length * 6.2) * k, y1: c.y + 7 * k }
      const hit = boxes.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)
      if (!hit || item.id === selectedId) {
        boxes.push(box)
        out.add(item.id)
      }
    }
    return out
  }, [places, project, home.x, home.y, k, selectedId])
  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-paper-2">
      <svg
        ref={svgRef}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        className="h-full w-full touch-none"
        role="img"
        aria-label={`Offline schematic map of ${pack.name}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(e) => zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15)}
      >
        <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="#efe8da" />
        {/* graticule every 0.01° */}
        <g stroke="#ddd3c2" strokeWidth={0.6 * k}>
          {Array.from({ length: Math.round((pack.map.bounds.east - pack.map.bounds.west) / 0.01) + 1 }, (_, i) => {
            const x = project({ lat: pack.map.bounds.north, lng: pack.map.bounds.west + i * 0.01 }).x
            return <line key={`v${i}`} x1={x} x2={x} y1={-H} y2={2 * H} />
          })}
          {Array.from({ length: Math.round((pack.map.bounds.north - pack.map.bounds.south) / 0.01) + 1 }, (_, i) => {
            const y = project({ lat: pack.map.bounds.south + i * 0.01, lng: pack.map.bounds.west }).y
            return <line key={`h${i}`} y1={y} y2={y} x1={-W} x2={2 * W} />
          })}
        </g>
        {/* neighbourhood areas */}
        {pack.map.neighbourhoods.map((n) => {
          const c = project(n.center)
          return (
            <g key={n.id}>
              <circle cx={c.x} cy={c.y} r={unitsPerKm * 0.7} fill="#f6f1e7" stroke="#cfc3ae" strokeWidth={k} strokeDasharray={`${4 * k} ${3 * k}`} />
              <text x={c.x} y={c.y - unitsPerKm * 0.7 - 4 * k} textAnchor="middle" fontSize={fs * 1.05} fill="#7c7366" fontFamily="var(--font-serif)" fontStyle="italic">
                {n.name}
              </text>
            </g>
          )
        })}
        {/* line to selected */}
        {selected && (
          <g>
            <line x1={home.x} y1={home.y} x2={project(selected.item).x} y2={project(selected.item).y} stroke="#1f1b16" strokeWidth={1.5 * k} strokeDasharray={`${5 * k} ${4 * k}`} />
            <text
              x={(home.x + project(selected.item).x) / 2}
              y={(home.y + project(selected.item).y) / 2 - 6 * k}
              textAnchor="middle"
              fontSize={fs * 1.1}
              fontWeight={600}
              fill="#1f1b16"
              stroke="#f6f1e7"
              strokeWidth={3 * k}
              paintOrder="stroke"
            >
              {formatDistance(selected.km)}
            </text>
          </g>
        )}
        {/* pins */}
        {places.map(({ item: p, km }) => {
          const c = project(p)
          const isSel = p.id === selectedId
          const clean = highlightClean && hasCleanEating(p)
          return (
            <g
              key={p.id}
              role="button"
              tabIndex={0}
              aria-label={`${p.name}, ${formatDistance(km)} from Home Base`}
              onClick={() => select(p.id)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(p.id)}
              className="cursor-pointer"
            >
              <circle cx={c.x} cy={c.y} r={14 * k} fill="transparent" />
              <circle
                cx={c.x}
                cy={c.y}
                r={(isSel ? 9 : 6) * k}
                fill={CATEGORY_COLOR[p.category]}
                stroke={clean ? '#3d7a4f' : '#fbf8f2'}
                strokeWidth={(clean || isSel ? 3 : 2) * k}
              />
              {labelled.has(p.id) && <text x={c.x + 10 * k} y={c.y + 4 * k} fontSize={fs * (isSel ? 1 : 0.85)} fontWeight={isSel ? 700 : 400} fill="#4a4339" stroke="#efe8da" strokeWidth={2.5 * k} paintOrder="stroke">
                {isSel ? `${p.name} · ${formatDistance(km)}` : formatDistance(km)}
              </text>}
            </g>
          )
        })}
        {/* home base */}
        <g role="button" tabIndex={0} aria-label={`Home Base: ${homeBase.name}`} onClick={() => select(homeBase.id)} className="cursor-pointer">
          <circle cx={home.x} cy={home.y} r={22 * k} fill="transparent" />
          <rect x={home.x - 11 * k} y={home.y - 11 * k} width={22 * k} height={22 * k} rx={5 * k} fill="#1f1b16" stroke="#f6f1e7" strokeWidth={3 * k} />
          <path
            d={`M ${home.x - 6 * k} ${home.y + 1 * k} L ${home.x} ${home.y - 6 * k} L ${home.x + 6 * k} ${home.y + 1 * k} M ${home.x - 4 * k} ${home.y} V ${home.y + 6 * k} H ${home.x + 4 * k} V ${home.y}`}
            stroke="#f6f1e7"
            strokeWidth={1.6 * k}
            fill="none"
          />
          <text x={home.x} y={home.y + 26 * k} textAnchor="middle" fontSize={fs} fontWeight={700} fill="#1f1b16" stroke="#efe8da" strokeWidth={3 * k} paintOrder="stroke">
            Home Base
          </text>
        </g>
      </svg>

      {/* scale bar + north */}
      <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-card/90 px-2 py-1 text-[10px] text-ink-2">
        <div className="h-1 border-x border-b border-ink-2" style={{ width: Math.max(8, Math.min(220, unitsPerKm / k)) }} />
        1 km · N ↑ · straight-line distances
      </div>
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <button type="button" aria-label="Zoom in" onClick={() => zoom(1 / 1.5)} className="grid h-11 w-11 place-items-center rounded-lg border border-line bg-card text-lg">
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoom(1.5)} className="grid h-11 w-11 place-items-center rounded-lg border border-line bg-card text-lg">
          −
        </button>
      </div>
      <div className="absolute left-2 top-2 flex gap-1">
        <button type="button" onClick={() => setVb(null)} className="min-h-9 rounded-lg border border-line bg-card px-2.5 text-xs">
          Nearby
        </button>
        <button type="button" onClick={() => setVb(full)} className="min-h-9 rounded-lg border border-line bg-card px-2.5 text-xs">
          Whole city
        </button>
      </div>
    </div>
  )
}
