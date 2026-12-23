# Wobbly Blades

Phone-friendly finder for drop-in shinny and skating near Runnymede and Bloor, Toronto.
Open it in Safari → Share → **Add to Home Screen**.

- **Data:** City of Toronto Open Data, "Registered Programs and Drop-in Courses Offering" (Open Government Licence – Toronto).
  A GitHub Action (`.github/workflows/refresh.yml`) runs `scripts/fetch.mjs` every morning and commits `data/sessions.json`.
- **Rinks, parking, watchlist:** edit `data/rinks.json`. `match` must be the City's exact location name.
  `parking` is `green` / `yellow` / `red`; `watch: false` rinks only show with "Other rinks" on.
- **Ages:** sessions show if a kid fits, or is up to 2 years under the minimum ("might squeeze in").
- **Drive times** are estimates from straight-line distance, not live traffic.
- **Starting point:** tap the 📍 button. Intersections ("Keele & Bloor") use the City's Intersection File, trimmed into
  `data/intersections.json` by `scripts/build-intersections.mjs` (rerun occasionally). Addresses use OpenStreetMap Nominatim.
  "Use my current location" uses the phone's GPS. The choice is remembered on the phone until changed.
- **Voice:** tap the puck and talk ("shinny tomorrow morning", "what's on near Keele and Bloor this weekend").
  Uses the phone's built-in speech recognition and voice (free, no account). If the phone won't listen inside the
  home-screen app, a box appears where you can type or use the keyboard's 🎤 dictation; answers are still read aloud.
- **Indoor / Outdoor:** the first two chips. Indoor = City arenas within ~25 min of home (added from the City facilities list; parking ratings are guesses). Voice understands "indoor", "arena", "outdoor".
- **Rink alerts:** `data/alerts.json`, from the City's live rink-status feed, refreshed hourly 7am–10pm.
- **Stick & puck:** no City rink near home runs it; the filter appears automatically if any shows up in the data.

Run locally: `NODE_USE_ENV_PROXY=1 node scripts/fetch.mjs` (proxy flag only needed behind a proxy), then serve the folder with any static server.
