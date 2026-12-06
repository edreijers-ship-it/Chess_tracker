# Chess Progress Tracker — Project Specification

Living reference for developing the app. Update this file in the same pull request as any change that alters behaviour, data format or scope.

- **Status:** v5.0 (Drive sync, installable app, usability, Lichess / Chess.com import, insight: players, mistake tags, openings, tournaments). Phases 2–5 done; next phase to be agreed.
- **Owner:** edreijers-ship-it
- **Main file:** `chess-progress-tracker.html`

---

## 1. Purpose

Help a parent and child (two players) build a steady chess training habit and see their progress over time. The app tracks training sessions, games, ratings and goals, and compares each week against a simple training plan.

### Guiding principles

1. **Zero setup.** Open one HTML file in any browser. No install, server or build step. A Google account is needed only for the optional Drive sync.
2. **Private by default.** Data stays on the device unless the user signs in to Google Drive sync, which stores it only in the user's own Drive.
3. **Fast logging.** Logging a session should take under 15 seconds on a phone.
4. **Process over results.** Encourage consistent practice and small goals, not only rating chasing.
5. **Backwards compatible data.** A backup exported from any earlier version must still import.

## 2. Users

| User | Needs |
|---|---|
| Child player | Simple, motivating view: streak, weekly plan ticks, goals. |
| Parent player | Same as child, plus oversight of the child's progress. |
| Parent as coach | Compare both players and spot patterns (activity, results, mistakes). |

Today there are exactly two fixed profiles, internally `son` and `dad`, with display names the user can rename.

## 3. Current features (v5.0)

### 3.1 Profiles
- One tab per player in the header (Son and Dad by default). Clicking one switches the active profile; its accent colour changes the UI. Each player gets the first free colour of `PROFILE_COLORS` (blue `#2563eb`, green `#059669`, violet, orange, pink, teal, olive, amber), stored as an index in `profile.color` so it is the same on every device.
- **＋** adds a player (name prompt, up to 8 players; the button hides at 8). Tabs are ordered by `createdAt`.
- **🗑** removes the selected player after a confirm: the profile becomes a tombstone (their entries and goals stay stored but are hidden), with **Undo** for 7 seconds. The last remaining player can't be removed.
- Rename with the ✎ button next to the tabs (renames the selected profile; works on phones) or by double-clicking a tab. Max 40 characters.
- The selected tab is a per-device setting (`chessProgress.active`), not synced.

### 3.2 Log activity
Fields:

| Field | Shown for | Rules |
|---|---|---|
| Date | all | Required. Defaults to today. Cannot be in the future. |
| Activity | all | `tactics`, `game`, `lesson`, `tournament`, `other`. |
| Minutes | all | Number ≥ 0, default 15. |
| Puzzles solved | tactics | Saved only for tactics, else 0. |
| Result | game | `win` / `draw` / `loss`. Saved only for games, else `null`. |
| Opponent rating | game | Optional. Saved only for games. |
| Rating after session | all | Optional. Feeds "Current rating" and the chart. |
| Rating type | all | `rapid`, `blitz`, `classical`, `bullet`, `puzzle`, `fide`, `national`, `other`. Saved only when a rating is entered. Defaults to the type of the profile's most recent rating (else rapid). |
| Tournament name | tournament | Optional, ≤ 60 chars (`tName`). |
| Points scored / Rounds | tournament | `rounds` whole number 1–50; `score` in steps of 0.5 and ≤ rounds (form refuses otherwise; `normalize()` drops an invalid score). |
| Performance rating | tournament | Optional (`perf`). |
| Opening | game | Optional, ≤ 60 chars; suggestions from openings already used. Imported games fill it from Lichess/Chess.com. |
| Mistakes / tags | all | One-tap chips: hung a piece, missed tactic, time trouble, opening trouble, calculation error, endgame technique, didn't castle, lost focus; plus own tags (type + Enter). Saved lowercase, unique, ≤ 30 chars, max 8. |
| Notes | all | Free text. |

**Editing:** ✎ in History loads the entry into this form (title "Edit entry", buttons *Save changes* / *Cancel*). Saving updates the same record (same `id` and `createdAt`, new `updatedAt`). Switching profile cancels the edit.

### 3.3 Dashboard cards
All "Nd" windows cover the last N calendar days **including today**, and ignore entries dated after today.

- **Current rating:** rating of the latest entry (by date, then by the order logged) that has a rating and is not in the future. The sub-line names its type, then the latest rating of each other type (e.g. "Rapid · Blitz 1060 · Puzzle 1400").
- **Day streak:** consecutive days with at least one entry, ending today, or yesterday if nothing is logged yet today.
- **Sessions 7d / 30d**, **Minutes 30d**, **Puzzles 30d**, **Tournaments 30d**.
- **Games 30d** with a W / D / L split.

### 3.4 Rating chart
- Points are placed by **date** (time axis), y = rating. Future-dated entries are left out.
- **One line per rating type**, coloured by type in a fixed order (rapid blue `#257de0`, blitz orange `#f47230`, classical aqua `#00b894`, bullet yellow `#f2a600`, puzzle pink `#ee7fac`, FIDE green `#008a17`, national violet `#6a4ce2`, other red `#ec4647`). Colour follows the type, never its position. The palette passes the colour-blind separation check; because some colours are light on white, lines always carry a legend/labels and History is the table view.
- Controls: *Rating type* (All types, or only the types that have data) and *Compare with* (a dropdown: nobody, or any other player). The compared player's lines are dashed with hollow markers.
- With 2+ lines a legend is shown, and with up to 4 lines each line is also labelled at its end. One line: no legend.
- Hover/tap a point: tooltip with date, player, type and rating.

### 3.5 This week vs plan
Week runs Monday to Sunday. Targets per profile, editable with *Edit targets* (stored on the profile record, synced). Defaults:

| Item | Default target |
|---|---|
| Tactics sessions | 5 |
| Games played | 3 |
| Lessons / club | 1 |
| Total minutes | 120 |

A tick appears when the target is met.

### 3.6 Goals
Free-text goals per profile; tick to complete, ✕ to delete (with *Undo*).

### 3.7 History
Table of all entries, newest first. The notes column shows the opening and tags as small chips before the note; tournament details show name, score/rounds and performance. Entries on the same date appear in reverse logging order (`createdAt`). Rating column shows the value and type. ✎ edits (3.2). ✕ deletes immediately (kept as a tombstone, see 4.2) and shows a message with **Undo** for 7 seconds; undo restores the record with a new `updatedAt`, so the restore also syncs.

### 3.8 Backup
- **Export JSON:** downloads `chess-progress-YYYY-MM-DD.json` with the full v2 data (tombstones included).
- **Import JSON:** accepts v1 or v2 files, validates them (see 4.3) and **merges** them into the current data with the sync merge rule (4.4). It adds what the backup has but doesn't undo newer changes. Invalid files show an error and change nothing.
- **Backup reminder:** a banner when Drive sync is off, there are entries, and there has been no export on this device for 14 days (or ever). Buttons: *Export now*, *Connect Google Drive* (hosted version), *Remind me later* (3 days). Stored per device in `chessProgress.backup` (`lastExport`, `snoozeUntil`).
- **Reset all:** after confirmation, deletes all data for both profiles and resets the names. Done with tombstones, so with sync on it also clears the other devices.

### 3.9 Google Drive sync
Setup guide: [GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md).

- Shown only when `GOOGLE_CLIENT_ID` is set and the page is served over `https://`. Opened as a local file the app works without sync.
- Header shows status and one action: *Not synced → Connect Google Drive*, *Syncing…*, *Synced HH:MM → Sync now*, *Sign in to sync → Sync*, *Sync error → Retry*, plus *Disconnect*.
- Sign-in with Google Identity Services token client, in the browser, no server. Scope `drive.file`. Access token (~1 h) kept in localStorage (`chessProgress.sync`) with its expiry; after expiry the user clicks once to renew (browsers only allow the Google popup from a click).
- One file, `chess-progress-data.json`, in the root of the user's Drive. Its id is remembered; if it's gone, the app searches by name, otherwise creates it.
- Sync = read Drive file → merge with local (4.4) → save locally and re-render → write merged data back. Runs on page open, ~2 s after each change (debounced), on returning to the tab, on coming back online, and on *Sync now*. Only one sync runs at a time; a change during a sync queues another.
- If the Drive file can't be read as tracker data, sync stops with an error and **never overwrites it**.
- All devices must sign in with the same Google account (with `drive.file`, a file shared from another account isn't visible to the app).
- *Disconnect* revokes the token and stops syncing on that device; data stays on the device and in Drive.

### 3.10 Installable app
- `manifest.webmanifest` (name, icons in `icons/`, standalone display, start page `chess-progress-tracker.html`) and iOS meta tags / `apple-touch-icon`.
- `sw.js` service worker, registered only on `https://`: pages are network-first (updates arrive immediately) with the cached copy used offline; icons/manifest are cache-first; requests to other sites (Google sign-in, Drive) are never cached. Bump `CACHE` in `sw.js` when the list of cached files changes.
- Install: Android Chrome → menu → *Install app* / *Add to Home screen*; iPhone Safari → Share → *Add to Home Screen*; desktop Chrome/Edge → install icon in the address bar.

### 3.11 Import from Lichess and Chess.com
- Panel *Online accounts*, per profile: Lichess and Chess.com usernames (stored on the profile record as `accounts`, synced). Saving usernames starts an import; *Import games now* imports on demand. An automatic import runs ~3 s after opening (after the first Drive sync) when the last one on this device is more than 6 hours old.
- **APIs (public, no login, called from the browser):**
  - Lichess: `GET https://lichess.org/api/games/user/{username}?since=…&max=300&opening=true&moves=false&perfType=…` with `Accept: application/x-ndjson`.
  - Chess.com: `GET https://api.chess.com/pub/player/{username}/games/archives`, then each monthly archive since the last import, **one request at a time** (Chess.com rate-limits parallel requests).
- **What is imported:** finished standard-chess games of that user (rated and casual). Variants (960 etc.), aborted games and games not played by the user are skipped. First import: last 90 days; later imports: games after the newest one seen (per device, `chessProgress.imports`). At most 300 games per platform per import.
- **Mapping to an entry:** type `game`; date = local date of the game end; result from the user's side (Chess.com draw codes: agreed, repetition, stalemate, insufficient, 50move, timevsinsufficient); opponent rating; minutes (Lichess: first to last move; Chess.com: PGN start time to end time, else estimated from the time control); notes = "vs opponent · opening" (+ "· casual"); `source` = `lichess`/`chesscom`; `url` = link to the game.
- **Ratings:** only for rated bullet/blitz/rapid/classical games (Lichess `ultraBullet` counts as bullet). Lichess = rating before + `ratingDiff`; Chess.com = the rating in the game record (after the game). Correspondence/daily games are imported without a rating.
- **Platform ratings are separate:** rating key = platform + type ("Lichess Blitz", "Chess.com Rapid"), kept apart from each other and from manual ratings in the Current rating card, the chart filter and the chart lines. In the chart, colour = time control; marker shape = source (circle manual, square Lichess, diamond Chess.com). The form's default rating type only looks at manual ratings.
- **No duplicates, edits win:** an imported entry's id is `lichess-<gameId>` / `chesscom-<uuid>`, so a game is added once, also across devices (merge by id). Games whose id already exists — including deleted ones (tombstones) — are skipped, so a deleted game stays deleted. `createdAt`/`updatedAt` = the game's end time, so edits or deletes made in the app always win over another device's import of the same game.
- **Lichess puzzles:** one *Tactics* entry per UTC day with puzzle activity, id `lichess-puzzles-YYYY-MM-DD`. Public endpoints `GET /api/user/{username}/rating-history` ("Puzzles" points → puzzle rating per day, goes back far) and `GET /api/user/{username}/activity` (recent weeks only: solved = win + solved-with-hint, failed = loss, rating after). Minutes estimated at 1 per puzzle. Rating key "Lichess Puzzle". Each import re-checks the last 2 days, so puzzles solved later the same day update the entry — unless the entry was edited or deleted in the app (`importedAt` marks the last automatic update). Days only known from rating history have a rating but 0 puzzles.
- **Chess.com puzzles:** not imported. The public API has no puzzle activity and no current puzzle rating (only highest/lowest).
- History shows a source badge linking to the game. Failures (unknown user, offline, rate limit) are shown in the panel and change nothing.

### 3.12 Patterns
Panel with a period selector (last 30 days, 90 days, 12 months, all time; default 30, per-session) for the selected player:
- **Most common mistakes:** count of each tag, highest first, as a bar list (top 8).
- **Results by opening:** games only, grouped by opening (case-insensitive): games, W/D/L and score % (win 1, draw ½), most played first (top 8).
- **Tournaments:** date, name, score/rounds, performance, newest first.
The *Tournaments 30d* card's sub-line shows the latest tournament result, e.g. "last: 3.5/5, perf 1310".

## 4. Data model

### 4.1 Storage
All reads/writes go through the `store` object (`load`, `save`, `loadActive`, `saveActive`); every change goes through `commit()` (purge old tombstones → save → render → schedule sync).

| localStorage key | Contents | Synced |
|---|---|---|
| `chessProgress.v2` | All data, schema v2 | yes (Drive file) |
| `chessProgress.v1` | Legacy v1 data, read once for migration and left untouched as a backup | no |
| `chessProgress.active` | Selected profile tab | no |
| `chessProgress.sync` | Sync settings: enabled, Drive file id, last sync, access token + expiry | no |
| `chessProgress.backup` | Backup reminder: last export time, snooze-until | no |
| `chessProgress.imports` | Per profile+platform: username, newest game seen, last check, games added | no |

Each browser and each address (`file://` path or website) has its own storage. Use Export/Import, or Drive sync, to move data.

### 4.2 Schema (v2)

```jsonc
{
  "schemaVersion": 2,
  "profiles": [
    { "id": "son", "name": "Son", "updatedAt": "2026-12-05T20:00:00.000Z",
      "color": 0,                                                               // index into PROFILE_COLORS
      "createdAt": "1970-01-01T00:00:00.000Z",                                  // orders the tabs
      "deleted": true,                                                          // only on removed players
      "targets": { "tactics": 5, "games": 3, "lessons": 1, "minutes": 120 },     // optional
      "accounts": { "lichess": "name", "chesscom": "name" } },                  // optional
    { "id": "dad", "name": "Dad", "updatedAt": "1970-01-01T00:00:00.000Z" }
  ],
  "entries": [
    {
      "id": "uuid",                      // unique
      "profileId": "son",
      "date": "2026-12-05",              // YYYY-MM-DD, local date
      "type": "game",                    // tactics | game | lesson | tournament | other
      "minutes": 30,                     // number ≥ 0
      "puzzles": 0,                      // number ≥ 0 (tactics only)
      "result": "win",                   // win | draw | loss for games, else null
      "opp": 1400,                       // number or null (games only)
      "rating": 1350,                    // number or null
      "ratingType": "rapid",             // rapid|blitz|classical|bullet|puzzle|fide|national|other; null without rating
      "source": "lichess",               // only on imported games: lichess | chesscom
      "url": "https://lichess.org/abcd1234", // only on imported games; must start with the platform's address
      "importedAt": "ISO time",          // only on imported Lichess puzzle days: time of the last automatic update
      "opening": "Italian Game",         // optional, games, ≤ 60 chars
      "tags": ["time trouble"],          // optional, lowercase, unique, ≤ 30 chars, max 8
      "tName": "Club Open",              // tournament only, optional
      "rounds": 5, "score": 3.5,         // tournament only, optional; score in 0.5 steps ≤ rounds
      "perf": 1420,                      // tournament only, optional
      "notes": "",
      "createdAt": "ISO time",           // when logged; orders same-day entries
      "updatedAt": "ISO time",           // last change; used by merge
      "deleted": true                    // only on tombstones
    }
  ],
  "goals": [
    { "id": "uuid", "profileId": "son", "text": "…", "done": false, "createdAt": "…", "updatedAt": "…" }
  ]
}
```

- **Ordering:** chronological views sort by `date`, then `createdAt`, then `id`.
- **Timestamps** come from `stamp()`, which never returns the same value twice on a device.
- **Tombstones:** deleting sets `deleted: true` and a new `updatedAt`; the record is hidden everywhere. Tombstones older than 90 days are purged. (A device offline for more than 90 days could bring a deleted record back; accepted.)
- **Profiles:** `son` and `dad` are created on first run; more can be added (ids from `uid()`). A removed profile is a tombstone; its entries keep their `profileId` so Undo brings everything back. Imported games no longer put the opening in `notes`; it goes in `opening`.

### 4.3 Validation and migration (`normalize()`)
Used on load, import and every Drive read. Returns clean v2 data or `null` (rejected).
- **v2** (`schemaVersion: 2`): needs a `profiles` array. Missing lists become empty; entries/goals without a `profileId` are dropped.
- **v1** (`profiles.son` and `profiles.dad` objects): migrated. Entries/goals get `profileId`; `createdAt`/`updatedAt` = 2000-01-01 + their position in the old list (keeps logging order); custom profile names get a 2000-01-01 `updatedAt` so they win over a new device's defaults. Migration is deterministic, so two devices migrating the same data produce identical records.
- Both: entries without a valid `YYYY-MM-DD` date are dropped, unknown activity types become `other`, numbers are coerced (invalid → `0`/`null`), goals without text are dropped, names are trimmed to 40 chars.

### 4.4 Merge rule (`mergeData()`)
Used by sync and import. For profiles, entries and goals separately: union by `id`; when both sides have a record, the one with the later `updatedAt` wins; on an exact tie a tombstone wins, otherwise a deterministic choice. Result is the same whichever side is passed first. Old tombstones are purged afterwards.

### 4.5 Schema changes
- Adding optional fields: keep `schemaVersion: 2` and key `chessProgress.v2`; give the field a default in `normalize()` and make sure the merge still works when one side lacks it.
- Breaking changes: introduce schema 3 / `chessProgress.v3`, migrate on load, and keep importing v1 and v2 backups. Old app versions must not overwrite a newer Drive file: bump the schema only together with a version check in sync.

## 5. Technical design

- One self-contained HTML file: inline CSS and vanilla JavaScript, no dependencies, no build.
- The UI is fully re-rendered from `data` and `active` after every change (`render()`).
- Code sections in the script: configuration → helpers → data model (`normalize`) → merging → storage layer (`store`) → queries → changes (`commit`) → rendering → Google Drive sync → event wiring.
- External code: only Google's sign-in script (`accounts.google.com/gsi/client`), loaded only when sync is available.
- `tests/app.test.js` checks the manifest, icons and service worker file list.
- `index.html` redirects to `chess-progress-tracker.html` so the hosted site root works.
- All user- or file-supplied text placed into HTML must go through `esc()`.
- Chart is drawn on `<canvas>` and redrawn on window resize.
- Supported browsers: current Chrome, Edge, Firefox and Safari (desktop and mobile).

### Tests and CI
- `tests/logic.test.js` loads the page's script into a Node sandbox with a fake DOM and tests the logic (ordering, date windows, rating, streak, validation, v1 migration, merge, tombstones, escaping, rating types, chart series, targets, edit/undo, backup reminder, Lichess/Chess.com game conversion and import against fake APIs, Lichess puzzle days) and sync against a fake Google Drive (create, merge, unreadable file, expired sign-in).
- Run locally: `node --test tests/*.test.js` (Node 18+).
- GitHub Actions (`.github/workflows/ci.yml`) runs the tests on every push and pull request to `main`.
- Every bug fix should add a test that fails before the fix.

## 6. Known limitations

- Games imported before v5.0 have the opening in their notes, not in the Opening field, so they don't appear under "Results by opening".
- A removed player's tombstone is purged after 90 days like any other; their entries then stay stored but unreachable (a later clean-up could delete them).
- Entries logged before v3.0 that have a rating get type "Other"; edit them to set the real type.
- Without Drive sync, data can be lost if the browser clears storage (for example iOS Safari after a period of not opening the page) or the file is moved.
- Drive sign-in lasts about an hour, then needs one click to renew.
- Two devices syncing at the exact same moment can still overwrite each other's latest change (no locking in the Drive API); the next sync from the other device restores it only if that device still has it.

## 7. Roadmap

Priorities are suggestions; reorder as needed.

### Phase 2 — Google Drive sync (data available from any device)
Placed before the usability work because it changes core parts of the app: where it runs, how data is stored, and the data model. Building the Phase 3 features on the current model would mean migrating them again.

1. ✅ **Storage layer** (`store`, `commit()`), see 4.1.
2. ✅ **Schema v2** with change times, tombstones and profile ids, automatic migration from v1, tests (4.2–4.4).
3. ✅ **Google Drive sync** (3.9).
4. ✅ **Hosting + Google client ID:** GitHub Pages from `main` (repo public) at `https://edreijers-ship-it.github.io/Chess_tracker/`; OAuth client ID set in `GOOGLE_CLIENT_ID` (origin `https://edreijers-ship-it.github.io`, consent screen in Testing mode, family accounts added as test users).
5. ✅ **Installable app:** web app manifest, icons and service worker (3.10).

### Phase 3 — Usability ✅
6. ✅ Edit an entry; confirm or undo delete.
7. ✅ Rename button that works on phones.
8. ✅ **Rating type** per entry (e.g. `blitz`, `rapid`, `classical`, `puzzle`, `fide`, `national`), with one chart line per type.
9. ✅ Date-based chart x-axis; option to show both players together.
10. ✅ Weekly targets editable per profile.
11. ✅ Backup reminder (e.g. "last export was 14 days ago"), shown only when Drive sync is off.

### Phase 4 — Automatic data ✅
12. ✅ **Lichess import:** from a username, fetch games and rating history via the public API (no login needed).
13. ✅ **Chess.com import:** monthly game archives and current ratings via the public API.
14. ✅ Avoid duplicates when importing the same games twice (use the source game id).

### Phase 5 — Insight ✅
15. ✅ Tags for openings and mistake types (e.g. "hung a piece", "time trouble"), with a "most common mistakes" view (3.12).
16. ✅ Tournament results (score, rounds, performance rating).
17. ✅ Any number of profiles (up to 8), with compare-with-any-player on the chart.

## 8. Definition of done (for any change)

- Behaviour matches this spec, and the spec is updated if behaviour changed.
- Old backups still import; existing saved data still loads.
- `node --test tests/*.test.js` passes, with new tests for new logic.
- Manually checked in one desktop and one mobile browser.
- Works offline from a double-clicked file.

## 9. Changelog

- **v5.0 (2026-12):** Phase 5. Add/remove players (up to 8, own colours, undo); chart compares with any player; opening field and mistake tags on entries; Patterns panel (most common mistakes, results by opening, tournaments); tournament name, score, rounds and performance; imported games store their opening in its own field.

- **v4.1 (2026-12):** Lichess puzzle import: daily Tactics entries with solved/failed counts and a "Lichess Puzzle" rating line.

- **v4.0 (2026-12):** Phase 4. Import games from Lichess and Chess.com (usernames per player, automatic and on-demand import, no duplicates, platform ratings kept separate with own chart lines and marker shapes, links to games). Chart end labels no longer overlap; History scrolls sideways on narrow screens.

- **v3.0 (2026-12):** Phase 3. Edit entries; undo delete (entries and goals); rename button; rating type per entry with one chart line per type; chart by date with compare-players option, legend, end labels and hover tooltips; per-profile weekly targets; backup reminder when sync is off.

- **v2.1 (2026-12):** Installable app (manifest, icons, offline service worker). Fix: Result/Opponent fields hidden for non-game activities. Phase 2 complete.

- **v2.0 (2026-12):** Schema v2 with automatic v1 migration; storage layer; Google Drive sync (needs one-time setup); import now merges instead of replacing; reset propagates through sync; `index.html` for hosting; tests for migration, merge and sync.

- **Roadmap update (2026-12):** Google Drive sync added as Phase 2, ahead of usability, because it changes hosting, storage and the data model. Hosting/installable app moved into Phase 2. Planned schema v2 documented (4.4).

- **v1.1 (2026-12):** Same-day entries now ordered by logging order (fixes wrong "Current rating"); import validates and cleans files; HTML escaping for ids and ratings; Export works in Firefox/Safari; 7/30-day windows are exact and ignore future dates; future dates blocked in the form; puzzles/result saved only for matching activity types; logic tests and CI added; this spec added.
- **v1.0 (2026-11):** First version: two profiles, activity log, dashboard, rating chart, weekly plan, goals, history, JSON backup.
