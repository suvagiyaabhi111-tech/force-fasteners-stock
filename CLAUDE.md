# Force Fasteners stock book: notes for Claude

- Single-file web app: `index.html` (CSS, JS, Gujarati and English strings, seed sizes, logo mark). No build step. Edit it directly.
- Installable on Android as a PWA: `manifest.webmanifest`, `sw.js` (network first, 4 s timeout, then the saved copy), `icons/`. Bump nothing for normal edits; `sw.js` always fetches fresh when online.
- Firebase (Firestore + anonymous auth) is imported on demand from gstatic inside try/catch. Settings come from `config.js` (`window.FF_CONFIG`) or Canvas globals. No `apiKey` = this-phone-only mode: seed sizes at 0 stock, kept in localStorage (`ff-stock-local`), no sample data. Configured but unreachable = error state with no sample data.
- Firestore paths: `artifacts/{dataId}/public/data/ff_sizes_v2` and `ff_history_v2`. Category values are stored as 'CHIP BOARD', 'DRY WALL', 'SDS CSK', 'SDS TRUSH', 'SDS PAN PHILIPS', 'SDS HEX'; only display names differ (CATEGORIES array). Do not rename the stored keys.
- Stock changes use `increment()` (`adjustStock`), not absolute writes.
- History entry: `{type: add|deduct|reset, undo?, sizeId, name, category, boxes, weightKg, remaining, remainingCartons, timestamp}`.
- Dry wall sizes on the price list are three entries each (`finish`: Nickel, Black, Antique; ids end `_nickel`, `_black`, `_antique`). Log entries carry `finish` when the size has one. Never write `undefined` fields to Firestore (use `logItem`).
- While every size is at 0 stock (`fresh`), nothing is flagged low. Alert limit 0 switches the alert off for a size (`alertLimit` uses `??`, not `||`).
- A size with `boxWeightKg: 0` means "weight not set": KG entry is refused, box and carton entry work.
- Seed sizes cover the whole price list (84 rows, same sizes and pieces in both list versions; 120 entries with the dry wall finishes) plus 4 weight-chart extras without a finish.
- Brand: navy #0E2A57, gold #BE9640, text gold #7A5B22, light warm background, Montserrat + Noto Sans Gujarati, tagline "Strength in Every Turn". The logo mark is cut from the original artwork; never redraw it.
- Copy rules: sentence case, no exclamation marks, English "Carton" (the Gujarati still says કાર્ટૂન, to be confirmed with the owner).
- Live Firestore was never run in the build environment (network blocked). Test the real wiring on a device after setup.
