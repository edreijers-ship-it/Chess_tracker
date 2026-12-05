# Chess Progress Tracker — Project Specification

Living reference for developing the app. Update this file in the same pull request as any change that alters behaviour, data format or scope.

- **Status:** v1.1 (single-file offline app, bug-fix release). Next: Phase 2, Google Drive sync.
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

## 3. Current features (v1.1)

### 3.1 Profiles
- Two tabs in the header. Clicking one switches the active profile; its accent colour changes the UI (son blue `#2563eb`, dad green `#059669`).
- Double-click a tab to rename (max 40 characters).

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
| Notes | all | Free text. |

### 3.3 Dashboard cards
All "Nd" windows cover the last N calendar days **including today**, and ignore entries dated after today.

- **Current rating:** rating of the latest entry (by date, then by the order logged) that has a rating and is not in the future.
- **Day streak:** consecutive days with at least one entry, ending today, or yesterday if nothing is logged yet today.
- **Sessions 7d / 30d**, **Minutes 30d**, **Puzzles 30d**, **Tournaments 30d**.
- **Games 30d** with a W / D / L split.

### 3.4 Rating chart
Line chart of all entries with a rating, oldest to newest, for the active profile. Points are evenly spaced (not by date — see roadmap).

### 3.5 This week vs plan
Week runs Monday to Sunday. Fixed targets:

| Item | Target |
|---|---|
| Tactics sessions | 5 |
| Games played | 3 |
| Lessons / club | 1 |
| Total minutes | 120 |

A tick appears when the target is met.

### 3.6 Goals
Free-text goals per profile; tick to complete, ✕ to delete.

### 3.7 History
Table of all entries, newest first. Entries on the same date appear in reverse logging order. ✕ deletes an entry immediately.

### 3.8 Backup
- **Export JSON:** downloads `chess-progress-YYYY-MM-DD.json` with the full state.
- **Import JSON:** replaces all data with the file's contents after validation (see 4.3). Invalid files show an error and change nothing.
- **Reset all:** after confirmation, deletes all data for both profiles.

## 4. Data model

### 4.1 Storage
- `localStorage` key `chessProgress.v1`. The whole state is saved as JSON after every change.
- Data belongs to one browser and one file location (for `file://` pages, moving the file can make the data appear lost). Backups are the user's responsibility today.

### 4.2 Schema

```jsonc
{
  "active": "son",                       // "son" | "dad"
  "profiles": {
    "son": {
      "name": "Son",                     // string, ≤ 40 chars
      "entries": [
        {
          "id": "uuid",                  // string, unique within profile
          "date": "2026-12-05",          // YYYY-MM-DD, local date
          "type": "game",                // tactics | game | lesson | tournament | other
          "minutes": 30,                 // number ≥ 0
          "puzzles": 0,                  // number ≥ 0 (tactics only)
          "result": "win",               // win | draw | loss for games, else null
          "opp": 1400,                   // number or null (games only)
          "rating": 1350,                // number or null
          "notes": ""                    // string
        }
      ],
      "goals": [
        { "id": "uuid", "text": "…", "done": false }
      ]
    },
    "dad": { /* same shape */ }
  }
}
```

**Ordering rule:** the `entries` array is kept in the order entries were logged. Any chronological view sorts by `date` with a stable sort, so entries on the same date keep their logging order. Never sort by `id` (ids are random).

### 4.3 Validation (`normalize()`)
Used both on load and on import. A file is rejected if it has no `profiles.son` and `profiles.dad` objects. Otherwise:
- Missing `entries` / `goals` lists become empty lists.
- Entries without a valid `YYYY-MM-DD` date are dropped.
- Unknown activity types become `other`.
- Numbers are coerced; invalid or non-positive values become `0` or `null`.
- Goals without text are dropped.

### 4.4 Planned schema v2 (Phase 2, for sync)
Needed so two devices can edit offline and be merged safely:
- Top level: `schemaVersion: 2`, `updatedAt` (ISO time).
- Each entry, goal and profile gets `updatedAt` (ISO time of last change).
- Deleting keeps a tombstone (`deleted: true`, `updatedAt`) instead of removing the record, so a delete on one device isn't undone by another. Tombstones older than 90 days can be purged.
- Entries get `createdAt`; chronological ordering becomes `date`, then `createdAt` (array order is not reliable after a merge).
- Profiles move from fixed `son`/`dad` keys to a list with ids, so later "any number of profiles" doesn't need another migration. Existing `son`/`dad` become profiles with those ids.
- v1 data and v1 backups are migrated automatically on load/import.

### 4.5 Schema changes
- Adding optional fields: keep key `chessProgress.v1`, give the field a default in `normalize()`.
- Breaking changes: introduce `chessProgress.v2`, migrate from v1 on first load, keep importing v1 backups.

## 5. Technical design

- One self-contained HTML file: inline CSS and vanilla JavaScript, no dependencies, no build.
- The UI is fully re-rendered from `state` after every change (`render()`).
- All user- or file-supplied text placed into HTML must go through `esc()`.
- Chart is drawn on `<canvas>` and redrawn on window resize.
- Supported browsers: current Chrome, Edge, Firefox and Safari (desktop and mobile).

### Tests and CI
- `tests/logic.test.js` loads the page's script into a Node sandbox with a fake DOM and tests the logic (ordering, date windows, rating, streak, import validation, escaping).
- Run locally: `node --test tests/*.test.js` (Node 18+).
- GitHub Actions (`.github/workflows/ci.yml`) runs the tests on every push and pull request to `main`.
- Every bug fix should add a test that fails before the fix.

## 6. Known limitations

- Exactly two profiles, hard-coded as `son` / `dad`.
- Entries can't be edited; delete has no confirmation or undo.
- Renaming needs a double-click, which doesn't work on touch screens.
- One rating line mixes all rating types (blitz, rapid, puzzle, FIDE…).
- Chart x-axis is by entry, not by date; it shows one player at a time.
- Weekly targets are fixed in code.
- Data can be lost if the browser clears storage (for example iOS Safari after a period of not opening the page) or the file is moved. Data is only on one device. (Addressed by Phase 2.)

## 7. Roadmap

Priorities are suggestions; reorder as needed.

### Phase 2 — Google Drive sync (data available from any device)
Placed before the usability work because it changes core parts of the app: where it runs, how data is stored, and the data model. Building the Phase 3 features on the current model would mean migrating them again.

1. **Host on GitHub Pages** (`https://edreijers-ship-it.github.io/…`). Required: Google sign-in only works from an `https://` address, not from a double-clicked file. The downloadable single file keeps working offline without sync.
2. **Storage layer:** move all reads/writes behind one module (`loadLocal`, `saveLocal`, `pull`, `push`) so the UI no longer touches `localStorage` directly.
3. **Schema v2** with change times, tombstones and profile ids (see 4.4), plus automatic migration from v1 and tests for it.
4. **Google Drive sync:**
   - Sign in with Google Identity Services in the browser; no server.
   - Scope `drive.file` (the app can only see files it created; non-sensitive scope).
   - Data stored as one JSON file, `chess-progress-data.json`, in a "Chess Tracker" folder in the user's Drive, so it's visible and can be downloaded or restored by hand.
   - localStorage stays as the offline copy. Sync on open, after each change (debounced), and on a "Sync now" button.
   - Merge rule: per record, newest `updatedAt` wins; tombstones win over older edits. Never overwrite the Drive file with a blind replace.
   - Status shown in the header: signed in as, last synced, offline / error.
   - One-time setup by the owner: a Google Cloud project with the Drive API enabled and an OAuth client ID whose authorized origin is the GitHub Pages address. Each family member signs in with the Google account that owns the file (or the file is shared with them).
5. **Installable app:** web app manifest and service worker, so it installs on phones and works offline (moved here from the old Phase 4, since hosting happens in this phase).

### Phase 3 — Usability
6. Edit an entry; confirm or undo delete.
7. Rename button that works on phones.
8. **Rating type** per entry (e.g. `blitz`, `rapid`, `classical`, `puzzle`, `fide`, `national`), with one chart line per type.
9. Date-based chart x-axis; option to show both players together.
10. Weekly targets editable per profile.
11. Backup reminder (e.g. "last export was 14 days ago"), shown only when Drive sync is off.

### Phase 4 — Automatic data
12. **Lichess import:** from a username, fetch games and rating history via the public API (no login needed).
13. **Chess.com import:** monthly game archives and current ratings via the public API.
14. Avoid duplicates when importing the same games twice (use the source game id).

### Phase 5 — Insight
15. Tags for openings and mistake types (e.g. "hung a piece", "time trouble"), with a "most common mistakes this month" view.
16. Tournament results (score, performance rating).
17. Any number of profiles (data model is ready from Phase 2).

## 8. Definition of done (for any change)

- Behaviour matches this spec, and the spec is updated if behaviour changed.
- Old backups still import; existing saved data still loads.
- `node --test tests/*.test.js` passes, with new tests for new logic.
- Manually checked in one desktop and one mobile browser.
- Works offline from a double-clicked file.

## 9. Changelog

- **Roadmap update (2026-12):** Google Drive sync added as Phase 2, ahead of usability, because it changes hosting, storage and the data model. Hosting/installable app moved into Phase 2. Planned schema v2 documented (4.4).

- **v1.1 (2026-12):** Same-day entries now ordered by logging order (fixes wrong "Current rating"); import validates and cleans files; HTML escaping for ids and ratings; Export works in Firefox/Safari; 7/30-day windows are exact and ignore future dates; future dates blocked in the form; puzzles/result saved only for matching activity types; logic tests and CI added; this spec added.
- **v1.0 (2026-11):** First version: two profiles, activity log, dashboard, rating chart, weekly plan, goals, history, JSON backup.
