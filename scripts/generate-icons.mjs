#!/usr/bin/env node
// Renders the app icon (a terracotta globe on paper) to PNG with no dependencies (zlib only).
// Outputs public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png and public/favicon.svg.
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const PAPER = [246, 241, 231]
const ACCENT = [180, 83, 42]
const INK = [31, 27, 22]

function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 3 + 1))
  const SS = 3
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const [pr, pg, pb] = pixel((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size)
        r += pr; g += pg; b += pb
      }
      const o = y * (size * 3 + 1) + 1 + x * 3
      raw[o] = Math.round(r / SS / SS); raw[o + 1] = Math.round(g / SS / SS); raw[o + 2] = Math.round(b / SS / SS)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ])
}

/** Globe: filled circle with meridian/parallel lines and a small ink pin. `scale` shrinks it for maskable safe zone. */
function globe(scale) {
  const R = 0.34 * scale
  const lw = 0.018 * scale
  return (u, v) => {
    const x = u - 0.5, y = v - 0.5
    const d = Math.hypot(x, y)
    // pin (home base dot) at upper right of globe
    const px = 0.5 + R * 0.42 - 0.5, py = 0.5 - R * 0.28 - 0.5
    if (Math.hypot(x - px, y - py) < 0.055 * scale) return Math.hypot(x - px, y - py) < 0.03 * scale ? PAPER : INK
    if (d > R) return PAPER
    if (Math.abs(d - R) < lw) return PAPER
    const nx = x / R, ny = y / R
    // parallels
    for (const p of [-0.5, 0, 0.5]) if (Math.abs(ny - p) < lw / R) return PAPER
    // meridians: ellipses with horizontal radius a
    for (const a of [0.001, 0.5]) {
      const rr = Math.sqrt(Math.max(0, 1 - ny * ny)) * a
      if (Math.abs(Math.abs(nx) - rr) < lw / R) return PAPER
    }
    return ACCENT
  }
}

mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true })
const out = (name, buf) => writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), buf)
out('icon-192.png', png(192, globe(1)))
out('icon-512.png', png(512, globe(1)))
out('icon-maskable-512.png', png(512, globe(0.78)))
out('apple-touch-icon.png', png(180, globe(0.9)))

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#f6f1e7"/>
  <circle cx="32" cy="32" r="22" fill="#b4532a"/>
  <g fill="none" stroke="#f6f1e7" stroke-width="1.6">
    <circle cx="32" cy="32" r="22"/>
    <ellipse cx="32" cy="32" rx="11" ry="22"/>
    <line x1="32" y1="10" x2="32" y2="54"/>
    <line x1="10" y1="32" x2="54" y2="32"/>
    <line x1="13" y1="21" x2="51" y2="21"/>
    <line x1="13" y1="43" x2="51" y2="43"/>
  </g>
  <circle cx="41" cy="26" r="4.2" fill="#1f1b16" stroke="#f6f1e7" stroke-width="1.6"/>
</svg>
`
writeFileSync(new URL('../public/favicon.svg', import.meta.url), svg)
writeFileSync(new URL('../public/icons/icon.svg', import.meta.url), svg)
console.log('icons written to public/icons')
