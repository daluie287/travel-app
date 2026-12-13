**0 P0 · 6 P1 · 12 P2** — reviewed the current workspace and existing production artifacts. No files modified.

### P0 — Release blockers

None confirmed in the current Singapore build.

### P1 — Fix before relying on the app offline

1. **False “Offline ready” badge.** `src/lib/pwa.ts:39–46,64–74`  
   Any Workbox precache on the same origin containing any `index.html` qualifies. Another GitHub Pages project can trigger a green badge, as can an incomplete installation.  
   **Fix:** Require an activated registration matching this app’s scope and verify the current app’s shell and required assets against its own precache.

2. **Tile fallback permanently disabled after one successful tile.** `src/components/LiveMap.tsx:43–57`  
   `loaded` only increases. One cached or successful tile prevents automatic fallback even if every subsequent tile fails. Particularly problematic on flights with intermittent connectivity.  
   **Fix:** Track failures per viewport/loading cycle, reset counters appropriately, and introduce a timeout for stalled requests.

3. **Malformed persisted map filters can crash the app on every launch.** `src/components/MapTab.tsx:27–42`, `src/lib/filters.ts:19–24`  
   A stored `{"categories":null}` passes JSON parsing and crashes on `.length`. With the Map tab persisted, reopening repeats the crash.  
   **Fix:** Runtime-validate arrays, enum members and the boolean before restoring filters. Discard invalid values.

4. **Trip notes can be silently lost.** `src/components/ItineraryTab.tsx:24–26,111–120`, `src/lib/storage.ts:33–39`  
   Unmount cancels pending saves, and quota or storage failures are swallowed while the UI promises “Saved on this device.” Backgrounding or closing within the debounce window can lose edits.  
   **Fix:** Flush pending changes on unmount, `pagehide` and visibility changes. Return write success and display an unsaved warning when persistence fails.

5. **Changing Home Base leaves the itinerary pointing to the wrong hotel.** `destinations/singapore.json:655–658`, `src/components/ItineraryTab.tsx:91–97`, `src/App.tsx:110`  
   Set Raffles as Home Base. The arrival check-in still links to InterContinental Robertson Quay and recommends a Diamond upgrade. This affects all four trip lengths.  
   **Fix:** Introduce a dynamic Home Base reference, resolve it against the selected hotel, and make check-in guidance program-aware.

6. **Destination changes retain incompatible tab state.** `src/App.tsx:107–110`, `src/components/HotelsTab.tsx:101–103`, `src/components/FlightsTab.tsx:109–118`, `src/components/SchematicMap.tsx:63–64`  
   Once a second pack is added, switching destinations can retain the previous city’s neighbourhood filters, unavailable origin, or manually positioned schematic viewport. Results can appear empty.  
   **Fix:** Key destination-dependent tabs by `pack.slug`, or explicitly reconcile their state when the pack changes.

### P2 — Correctness and UX defects

7. **Empty destination collection passes validation and crashes startup.** `scripts/validate-core.mjs:147–150`, `src/lib/packs.ts:26`, `src/App.tsx:20–22`  
   Confirmed that `validateIndex({destinations:[]}, {})` returns no errors. Startup then dereferences an undefined pack.  
   **Fix:** Require at least one indexed pack and render a defensive empty state.

8. **Identical duplicate lounge IDs pass within the same group.** `scripts/validate-core.mjs:72–83`  
   The shared-lounge exception permits duplicate entries within a single departure array. It also rejects equivalent objects with differently ordered JSON properties.  
   **Fix:** Enforce uniqueness within each group and use structural equality for legitimate cross-group reuse.

9. **Lounge airport relationships are incompletely validated.** `scripts/validate-core.mjs:58–65`  
   Confirmed that adding a departure lounge at `ZZZ` to HKG passes validation. Only the shared arrival array receives airport checks.  
   **Fix:** Validate departure against origin, arrival against destination, and transit against intermediate route airports.

10. **An itinerary block can contain zero activities.** `destinations/schema.json:763–768`, `scripts/build-schema.mjs:187–199`  
    Confirmed that `slots: {morning: []}` passes. It consumes a priority-ranked day and renders an empty card instead of a flex day.  
    **Fix:** Add `minItems: 1` to the slot definition and regenerate the schema.

11. **Verification metadata cannot be attached to individual itinerary activities.** `destinations/schema.json:745–762`, `src/types/destination.ts:185–190`  
    The spec requires verification metadata on every item. Slot items forbid it, leaving independently verifiable suggestions covered only by the block’s status.  
    **Fix:** Make `SlotItem` extend `Verifiable`, update the schema, seed data and verification checks, and render item-level status.

12. **Timezone validation accepts invalid values.** `destinations/schema.json:46–49`, `scripts/build-schema.mjs:40`  
    Confirmed that `"Asia/Singapore junk"` passes. The pattern accepts arbitrary trailing text and nonexistent zones.  
    **Fix:** Validate actual timezone identifiers using `Intl.DateTimeFormat` in the shared validator.

13. **Schema and TypeScript disagree on `$schema`.** `destinations/schema.json:27–29`, `src/types/destination.ts:212–228`  
    A schema-valid pack containing `$schema` cannot be represented as a directly typed `DestinationPack` object literal without an excess-property error.  
    **Fix:** Add `$schema?: string` to `DestinationPack`.

14. **Checkbox persistence attaches to positions, not activities.** `src/lib/itinerary.ts:70–73`, `src/components/ItineraryTab.tsx:76–85`  
    Inserting or reordering activities during pack verification transfers existing checkmarks to different activities.  
    **Fix:** Give slot items stable IDs and use those IDs in persistence keys.

15. **Synthetic flex-day keys can collide with valid block IDs.** `src/lib/itinerary.ts:58–65`, `src/components/ItineraryTab.tsx:48–49`  
    A valid block named `flex-1` and the first generated flex day produce duplicate React keys.  
    **Fix:** Namespace synthetic keys using a character forbidden by the ID schema, such as `flex:1`.

16. **Schematic scale bar and drag calculations are incorrect when aspect ratios differ.** `src/components/SchematicMap.tsx:67–77,98,245`, `src/components/MapTab.tsx:94`  
    The SVG uses a 25:18 coordinate space, while desktop uses 16:10 and height can be capped. Width-only scaling ignores SVG letterboxing. The scale bar also clamps its width while retaining the same 1 km label.  
    **Fix:** Derive actual scaling from `getScreenCTM()` or both rendered dimensions. Adjust the labelled distance when constraining bar width.

17. **Compact sentence can hide the trip-length picker.** `src/components/SentenceHeader.tsx:23,106–112`  
    Both selects sit inside one truncated paragraph alongside the offline badge. Narrow screens or longer destination names can clip the second control.  
    **Fix:** Give each picker its own flex allocation, keep trip length nonshrinking, and shorten the badge in compact mode.

18. **Skip link overwrites the shareable selection hash.** `src/App.tsx:43–55,93–95`  
    Activating “Skip to plan” changes `#/singapore/7` to `#main`. Since the selection remains unchanged, the persistence effect does not restore the canonical hash. Copying the URL loses the intended trip.  
    **Fix:** Prevent default anchor navigation and programmatically focus and scroll to `main` without changing the hash.

### Checked and found sound

- **GitHub Pages base path:** Existing `dist/` uses relative asset URLs, `./sw.js`, relative registration scope, and manifest `start_url` and `scope` of `./`.
- **Precache:** Existing generated SW includes HTML, bundled destination data through the application JS, lazy Leaflet JS/CSS and icons.
- **Leaflet assets:** Local CSS import and `circleMarker`/`divIcon` avoid the default marker-path problem.
- **Itinerary selection:** Executed the implementation against Singapore for 3, 5, 7 and 10 days. All returned the correct length, pinned arrival/departure, and deterministic nested priority selections.
- **Distance math:** Haversine and walking-time calculations implement the specified formula correctly.
- **Current pack:** The destination validator passes Singapore with 10 hotels, 31 places and 11 itinerary blocks.

**Verification limitation:** I inspected the existing production artifacts and ran read-only Node checks, including in-memory validator mutations. I did not rebuild, modify files, or perform browser-level offline and iPhone interaction testing.
