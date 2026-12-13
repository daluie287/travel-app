# Travel Atlas v1 — Build Spec (for Claude Code)

You are implementing v1 of David Lu's personal travel planner web app in THIS directory (/workspace/travel-app, already git-initialised, branch main). Build the whole thing end to end, autonomously. Do not ask questions; make sensible decisions and document them.

## Who it's for
David: Qantas Frequent Flyer Platinum (= oneworld Emerald), IHG One Rewards Diamond Ambassador, Amex Platinum (Centurion + Priority Pass, FHR / The Hotel Collection). Based between HKG and SYD. Eats clean (wedding Feb 2027), did a sommelier course (high bar for wine bars), into specialty coffee, likes good-value / newly awarded Michelin 1-stars and low-key local traditional places. Uses it on his iPhone, often on flights => mobile-first and fully offline-capable.

## Stack
Vite + React + TypeScript + Tailwind CSS + Leaflet (react-leaflet ok) + Service Worker + Web App Manifest (PWA; vite-plugin-pwa/workbox is fine, or a hand-written SW) + Vitest.
- vite.config: base: process.env.VITE_BASE_PATH ?? './' so dist/ deploys to GitHub Pages subpaths. Use HashRouter or no router (no server rewrites on Pages).
- Scripts: dev, build (tsc -b && vite build), preview, test (vitest run), validate:destinations (node scripts/validate-destinations.mjs), lint optional.
- No backend, no API keys. All data bundled from destinations/*.json at build time (import.meta.glob) so it works offline.

## CORE ENTRY FLOW — top priority (David's explicit ask)
The very top of the page is an inline, sentence-style picker, dead simple:
  "I'm looking to go to [Singapore ▾] for [7 days ▾]"
- The bracketed parts are inline tappable selects styled as underlined/accented words within large editorial type (not form boxes). Destination from destinations/index.json / bundled packs; trip length 3 / 5 / 7 / 10 days.
- Zero extra setup steps: on first load it defaults to the first destination + the pack's recommended length (Singapore, 7) and IMMEDIATELY shows the complete loyalty-aware plan below. Changing either word instantly updates everything. Selection persisted in localStorage and reflected in the URL hash (e.g. #/singapore/7) for shareable links.
- Directly under the sentence: a compact plan summary strip (e.g. "Fly QF/CX via HKG · Stay InterContinental Robertson Quay (Home Base) · 12 picks nearby") + an "Offline ready" badge (green when SW has cached the app, grey/amber when not; also show "Offline" when navigator.onLine is false), and the pack's "Draft — unverified" / "Verified <date>" pill.

## Plan sections (all visible from the one flow)
Mobile: 4 bottom tabs with large touch targets (>=44px), sticky sentence header (collapses to a compact one-line version on scroll). Desktop (>=1024px): responsive multi-column layout, tabs become a side/top nav. Tabs:

1. Flights & Lounges — oneworld Emerald focused. Origin selector chips (HKG, SYD, All). Best oneworld routes (carrier, flight numbers if known, typical cabin, duration, award notes e.g. Qantas Points/Avios sweet spots, status earn note). Lounges grouped by departure / transit / arrival with access basis (First lounge / Emerald / Business), then Amex Platinum fallback (Centurion, Priority Pass) clearly labelled as fallback.
2. Hotels — shortlist grouped/filterable by neighbourhood chips. Each hotel card: program badge (IHG Diamond Ambassador / Amex FHR / Amex The Hotel Collection / Independent), Diamond perks summary (e.g. upgrade, breakfast/welcome amenity, late checkout per IHG terms — phrase generally), a "Deloitte corporate rate check" tag/reminder on IHG properties (field-driven), FHR benefits where applicable, neighbourhood, notes. Button "Set as Home Base" (persisted in localStorage per destination). Default Home Base = the pack's defaultHomeBaseId.
3. Map & Local — interactive Leaflet map with Carto light / OSM tiles when online. A graceful OFFLINE SCHEMATIC MAP (SVG) that auto-activates when offline or when tiles fail to load, and is toggleable ("Live map / Offline map"). The schematic plots lat/lng projected into the pack's bounds: neighbourhood labels/areas, the Home Base hotel (distinct marker), all filtered pins, with distance labels. Filter chips: Restaurants (sub-chips: michelin-1star, new-michelin, local-traditional, plus a "Clean eating" toggle that filters/highlights items with cleanEating picks), Wine Bars, Coffee, Gyms & Pools, Things to Do. A list under the map sorted by distance from Home Base. Tapping a pin or list item opens a bottom detail sheet: name, category, tags, neighbourhood, straight-line distance (haversine) + estimated walking time (distance*1.3 at 4.8 km/h — label it "≈ walk"), description, clean-eating menu highlights, sommelier notes (wine), loyalty notes, verified pill, Google Maps link (https://www.google.com/maps/search/?api=1&query=<name+lat,lng> or a placeId if provided). Leaflet CSS must be bundled locally (no CDN). Leaflet default marker icons must be fixed for Vite (or use divIcon/circleMarker).
4. Itinerary — day-by-day plan for the chosen length. Destination JSON carries itinerary day blocks each with a priority tier (core/recommended/optional) and suggested slots (morning/afternoon/evening) referencing place ids; the selection algorithm picks the right blocks for 3/5/7/10 days deterministically (document it; unit test it). If the pack has fewer blocks than days, fill with "Free day / flex" days. Each item: checkbox (localStorage per destination+length), links to the place detail. Plus a free-text trip notes area (localStorage).

## Reusable destination schema (Clara, another agent, will populate verified packs)
- destinations/schema.json (JSON Schema draft 2020-12, strict: additionalProperties false where sensible, required fields, enums for categories/tags).
- destinations/index.json listing available packs {slug, name, country, file}.
- src/types/destination.ts mirroring the schema.
- scripts/validate-destinations.mjs: validates every destinations/*.json pack (excluding schema/index) with Ajv (+ ajv-formats), AND does referential checks: unique ids, defaultHomeBaseId exists among hotels, itinerary place refs exist, index.json entries match files, lat/lng within pack bounds. Non-zero exit on failure, readable errors.
- Every item AND the pack metadata has "verified": boolean, plus optional "verifiedAt" (date) and "sources" (array of URLs). UI: subtle "Draft — unverified" pill when false, "Verified <date>" when true.
- Pack top-level structure roughly: schemaVersion, slug, name, country, timezone, currency, summary, recommendedDays, verified/verifiedAt/sources, map {center, zoom, bounds, neighbourhoods[{id,name,center,blurb}]}, flights {origins: {HKG:{routes[], lounges{departure[],transit[],arrival[]}}, SYD:{...}}, arrivalLounges, amexFallback[]}, hotels[], defaultHomeBaseId, places[] (category: restaurant|wine-bar|coffee|gym-pool|activity; tags; cleanEating {highlights[]}; sommelierNotes; neighbourhoodId; lat/lng; priceLevel; googleMapsQuery/placeId), itinerary {blocks[]}, tips[]. Refine as you see fit, but keep it clean and documented.
- destinations/singapore.json: a well-structured 1-week Singapore starter pack exercising EVERY section and field (routes from HKG and SYD on QF/CX/BA/JL etc., lounges at HKG/SYD/SIN incl. Qantas Singapore First/Business lounge, CX The Pier / The Wing, Amex Centurion / Priority Pass fallback options; IHG hotels like InterContinental Singapore (Bugis), InterContinental Robertson Quay, Hotel Indigo Katong, Kimpton/voco if real, plus FHR/THC hotels such as Raffles, Capella, The Fullerton Bay; ~20-30 places across categories in neighbourhoods like Tiong Bahru, Chinatown/Keong Saik, Robertson Quay, Katong, Bugis, Dempsey; itinerary blocks enough for 10 days). Use your best real-world knowledge but mark EVERYTHING "verified": false — this is draft seed data for Clara to verify. Do not claim Michelin status certainty; tags are drafts.

## Design
Warm editorial travel-atlas aesthetic: off-white/paper background, ink text, one warm accent (terracotta or deep teal), a serif display face for the sentence + headings (bundle a font locally or use a system serif stack — must work offline), clean sans for body. Generous spacing, restrained palette, cards not dashboards. Respect iPhone safe areas (env(safe-area-inset-*)), viewport-fit=cover, apple-mobile-web-app meta, apple-touch-icon, theme-color. Generate simple PNG icons (192, 512, maskable) — e.g. an SVG rendered to PNG via a small node script, or commit simple SVG + PNG files.

## Offline / PWA requirements
- Manifest with start_url and scope relative ("./") so it works under a Pages subpath.
- SW precaches all built assets (JS/CSS/fonts/icons/index.html and all destination data). Runtime-cache map tiles opportunistically (stale-while-revalidate, capped), but the app must never depend on them — the schematic map is the offline map.
- Register SW only in production builds. Offline badge reflects real cache status.
- No console errors on load in production build (including no failed requests that log errors when tiles are blocked offline — handle tileerror gracefully).

## Testing
Vitest unit tests for: haversine distance + walk-time estimate, itinerary selection for 3/5/7/10 days, schema validation of singapore.json (import the validator logic), filtering logic (category/sub-tag/clean eating), localStorage persistence helpers. Keep logic in pure modules under src/lib/ so it's testable.

## Repo hygiene
- CLAUDE.md and AGENTS.md (can share content; AGENTS.md for Codex/other agents incl. David's brother Alan): stack, scripts, folder layout, how to add a new destination pack step by step (copy template, fill, validate, add to index.json), verified-field conventions, schema validation, GitHub Pages deployment (VITE_BASE_PATH, gh-pages via GitHub Actions workflow — include .github/workflows/deploy.yml that builds and deploys to Pages on push to main, but do not push anything).
- README.md short. .gitignore (node_modules, dist).
- Also add destinations/_template.json (not validated as a pack, or excluded) as a starting point for Clara.

## Definition of done
npm install; npm run validate:destinations passes; npm test passes; npm run build passes with zero TS errors. Commit your work to main with clear messages (do NOT push, do not add remotes). At the end, print a concise summary of what you built and any known limitations.
