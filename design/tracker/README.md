# Tracker design (second front-end for the post-game map)

Drop this folder into `deadlock-postgame-map` as `design/tracker/`. Served at
`https://<host>.github.io/deadlock-postgame-map/design/tracker/` (add `index.html` if you prefer an explicit path).

- Query: `?m=<match id>&you=<account id>`. No `m` shows a picker (match number box plus recent matches when `you` is given).
- Title contract: `2DPS:MATCH <id>` once drawn, `2DPS:CLOSE` on the Close button, `2DPS-ERROR: ...` on failure.
- Data order: `http://127.0.0.1:47615`, then `https://2d-poststats.fly.dev` (`/match/<id>/metadata.json`; on a miss it calls
  `/seen?m=<id>` and re-checks at 30 s up to 4 times), then `api.deadlock-api.com` last. Hero/item/map art comes from the
  provider's asset routes.
- No local files, no build step, no storage. CSP is in `index.html` (connect-src lists the box, loopback and the API).
- Bump `?v=` on `game.css`, `game.js` and the document URL for every change (Pages caches 600 s).
- Map settings (collapsible panel under the map): death rings, colours per team or per player, trail length/width, marker size and names. Session only, not stored.
- Scoreboard has Overview, Souls by source and Damage by source views; the Players tab has a souls and damage split card. Math lives in `sources.js` (test: `node tests/sources.test.js [metadata.json]`).
- Tabs: Overview, Players, Souls, Damage, Verdicts work from the metadata document alone. Fights and Abilities are locked
  until the page reads the replay layers (not built).
- Damage: the matrix lists each hit twice (generic Bullet/Melee/Ability and the specific source); the page uses the
  specific ones for totals and the generic ones for the weapons/melee/abilities split.
- Not tested inside the game panel, only in a desktop browser.

- Abilities tab also reads `heroHits`, `heroStatus` and `abilityNotice` (helper families 18, 19, 20): a "Did it land?" table (casts followed within 10 s by an enemy-hero hit or status; lock-ons with a 0 duration do not count), parries, and statuses landed. A match read before those families existed shows a note instead. The replay logs hits, not misses, so "no enemy hero hit" is the honest label.
