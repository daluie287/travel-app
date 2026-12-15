# CLAUDE.md

Read **[AGENTS.md](./AGENTS.md)**. It is the shared guide for all agents and humans (stack, scripts, layout, how to add a destination pack, verified-field conventions, schema validation and GitHub Pages deployment).

Quick checklist before finishing any change:

```bash
npm run validate:destinations && npm test && npm run build
```

- Data lives in `destinations/*.json` and is validated by `scripts/validate-core.mjs`.
- Pure logic lives in `src/lib/` and is tested in `tests/`.
- Keep the app offline-first: no CDNs, no API keys, no web fonts.
- Seed data is draft. Never flip `verified` to true without `verifiedAt` and `sources`.
- 6 destinations: the five hubs (HKG, SIN, JFK, SFO, SYD) plus airport-focused Paris (CDG, `airportGuide`). Never add arrival lounges or invented routes for Paris; see "Airport-focused packs" in AGENTS.md.
