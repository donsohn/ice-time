# Rink Rat TO

Phone-friendly finder for drop-in shinny and skating near Runnymede and Bloor, Toronto.
Open it in Safari → Share → **Add to Home Screen**.

- **Data:** City of Toronto Open Data, "Registered Programs and Drop-in Courses Offering" (Open Government Licence – Toronto).
  A GitHub Action (`.github/workflows/refresh.yml`) runs `scripts/fetch.mjs` every morning and commits `data/sessions.json`.
- **Rinks, parking, watchlist:** edit `data/rinks.json`. `match` must be the City's exact location name.
  `parking` is `green` / `yellow` / `red`; `watch: false` rinks only show with "Other rinks" on.
- **Ages:** sessions show if a kid fits, or is up to 2 years under the minimum ("might squeeze in").
- **Drive times** are estimates from straight-line distance, not live traffic.
- **Stick & puck:** no City rink near home runs it; the filter appears automatically if any shows up in the data.

Run locally: `NODE_USE_ENV_PROXY=1 node scripts/fetch.mjs` (proxy flag only needed behind a proxy), then serve the folder with any static server.
