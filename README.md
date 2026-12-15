# Travel Atlas

A mobile-first, offline-capable personal travel planner. Choose where you're flying from, where you're going and for how long in one sentence and get a loyalty-aware plan: oneworld Emerald flights and lounges, IHG Diamond Ambassador and Amex FHR/THC hotels, a map of local picks that also works offline, and a day-by-day itinerary.

```bash
npm install
npm run dev                      # http://localhost:5173
npm run validate:destinations    # check destination packs
npm test
npm run build && npm run preview # production build with service worker
```

- Data: `destinations/*.json` (schema in `destinations/schema.json`, template in `destinations/_template.json`).
- Deploys to GitHub Pages through `.github/workflows/deploy.yml`.
- For conventions and how to add a destination, see [AGENTS.md](./AGENTS.md).

The five hub packs (Hong Kong, Singapore, New York, San Francisco, Sydney) are **draft seed data**. Every item is marked `verified: false` until someone checks it.

There are 6 destinations. The sixth, **Paris**, is airport-focused: a CDG Terminal 2A departure guide built around Cathay Pacific CX260 to Hong Kong, covering lounges, getting to CDG, the terminal layout, security tips, a leave-by estimate and airport hotels. Open it with `#/cdg/hong-kong/7`. Verified guide facts carry a date and official sources. Secondary reports, search excerpts, traveller-supplied flight details and rate quotes are identified separately. Map positions are approximate. Only CX260 CDG → HKG is loaded as a Paris route: other Paris pairs show "No route is loaded for this airport pair. No substitute routes are shown." and the CDG guide as a general reference, without the CX260 flight item or leave-by table.
