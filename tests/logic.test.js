// Logic tests for chess-progress-tracker.html. Run with: node --test tests/*.test.js
// Loads the page's <script> into a sandbox with a minimal fake DOM, then checks the logic.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "chess-progress-tracker.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

function fakeEl() {
  return {
    value: "", innerHTML: "", textContent: "", hidden: false, style: { setProperty() {} }, max: "",
    classList: { toggle() {} }, addEventListener() {}, getAttribute() { return null; }, appendChild() {}, reset() {}, scrollIntoView() {},
    getContext: () => new Proxy({}, { get: () => () => {} }), clientWidth: 600
  };
}
// opts: { v1, v2, clientId, fetch }
function sandbox(opts = {}) {
  const els = {};
  const store = {};
  if (opts.v1) store["chessProgress.v1"] = JSON.stringify(opts.v1);
  if (opts.v2) store["chessProgress.v2"] = JSON.stringify(opts.v2);
  if (opts.backup) store["chessProgress.backup"] = JSON.stringify(opts.backup);
  if (opts.sync) store["chessProgress.sync"] = JSON.stringify(opts.sync);
  let src = script;
  // Tests choose the client id themselves, whatever the page is configured with.
  src = src.replace(/const GOOGLE_CLIENT_ID = "[^"]*";/, 'const GOOGLE_CLIENT_ID = "' + (opts.clientId || "") + '";');
  const ctx = {
    document: { getElementById: id => (els[id] ||= fakeEl()), body: fakeEl(), head: fakeEl(), createElement: fakeEl, addEventListener() {}, visibilityState: "visible" },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    window: { addEventListener() {}, devicePixelRatio: 1 },
    location: { protocol: opts.protocol || "file:" },
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    crypto: { randomUUID: () => Math.random().toString(36).slice(2) },
    alert() {}, confirm: () => true, prompt: () => null,
    setTimeout: () => 0, clearTimeout() {},
    fetch: opts.fetch || (async () => { throw new Error("no network in tests"); }),
    console, Blob: function () {}, URL: { createObjectURL: () => "", revokeObjectURL() {} }, FileReader: function () {}
  };
  vm.createContext(ctx);
  vm.runInContext(src + `
;globalThis.__t = {
  get data() { return data; }, set data(v) { data = v; },
  get active() { return active; }, set active(v) { active = v; },
  get syncCfg() { return syncCfg; }, get syncState() { return syncState; },
  chrono, inRange, ratingNow, normalize, mergeData, purgeTombstones, esc, todayStr, daysAgo, streak,
  renderEntries, renderGoals, addEntry, addGoal, removeRecord, updateRecord, renameProfile, resetAll,
  myEntries, myGoals, profile, syncNow, store,
  ratingsByType, chartSeries, targetsFor, setTargets, restoreRecord, backupDue, lastRatingType
};`, ctx);
  return { t: ctx.__t, els, store };
}
const iso = ms => new Date(ms).toISOString();
let n = 0;
const entry = (o) => Object.assign({ id: "e" + (++n), profileId: "son", type: "tactics", minutes: 15, puzzles: 0, result: null, opp: null, rating: null, notes: "", createdAt: iso(1e12 + n), updatedAt: iso(1e12 + n) }, o);
const json = (x) => JSON.parse(JSON.stringify(x)); // copy out of the sandbox realm

// ---------- ordering & stats ----------
test("current rating uses the entry logged last on the same day", () => {
  const { t } = sandbox();
  const day = t.daysAgo(1);
  t.addEntry({ date: day, type: "game", rating: 1200 });
  t.addEntry({ date: day, type: "game", rating: 1250 });
  assert.strictEqual(t.ratingNow(), 1250);
});

test("history is newest first and keeps logging order within a day", () => {
  const { t } = sandbox();
  const d1 = t.daysAgo(2), d2 = t.daysAgo(1);
  const es = [entry({ id: "b", date: d2, createdAt: iso(2) }), entry({ id: "z", date: d1, createdAt: iso(3) }), entry({ id: "a", date: d2, createdAt: iso(5) })];
  assert.strictEqual(t.chrono(es).reverse().map(e => e.id).join(), "a,b,z");
});

test("last 7 days covers exactly 7 calendar days and excludes future dates", () => {
  const { t } = sandbox();
  t.data.entries.push(entry({ date: t.todayStr() }), entry({ date: t.daysAgo(6) }), entry({ date: t.daysAgo(7) }), entry({ date: t.daysAgo(-3) }));
  assert.strictEqual(t.inRange(7).length, 2);
});

test("future-dated ratings do not become the current rating", () => {
  const { t } = sandbox();
  t.data.entries.push(entry({ date: t.daysAgo(1), rating: 1100 }), entry({ date: t.daysAgo(-5), rating: 2000 }));
  assert.strictEqual(t.ratingNow(), 1100);
});

test("streak counts consecutive days ending today or yesterday", () => {
  const { t } = sandbox();
  t.data.entries.push(entry({ date: t.daysAgo(1) }), entry({ date: t.daysAgo(2) }), entry({ date: t.daysAgo(4) }));
  assert.strictEqual(t.streak(), 2);
});

test("profiles only see their own entries; deleted entries are hidden", () => {
  const { t } = sandbox();
  t.data.entries.push(entry({ date: t.daysAgo(1), profileId: "son" }), entry({ date: t.daysAgo(1), profileId: "dad" }), entry({ date: t.daysAgo(1), deleted: true }));
  assert.strictEqual(t.myEntries().length, 1);
  t.active = "dad";
  assert.strictEqual(t.myEntries().length, 1);
});

// ---------- migration & validation ----------
const V1 = { active: "dad", profiles: {
  son: { name: "Kid", entries: [{ id: "x2", date: "2026-11-30", type: "tactics", minutes: 15, puzzles: 12 }, { id: "x1", date: "2026-11-30", type: "game", result: "win", rating: 1300 }], goals: [{ id: "g1", text: "Castle early", done: true }] },
  dad: { name: "Dad", entries: [{ id: "1", date: "2026-11-30", type: "game", minutes: 30, result: "draw", opp: 1400, rating: 1350, notes: "ok" }], goals: [] }
} };

test("v1 data in localStorage is migrated to v2 on load", () => {
  const { t, store } = sandbox({ v1: V1 });
  assert.strictEqual(t.data.schemaVersion, 2);
  assert.strictEqual(t.active, "dad");
  assert.strictEqual(t.profile("son").name, "Kid");
  assert.strictEqual(t.data.entries.length, 3);
  assert.strictEqual(t.data.goals[0].profileId, "son");
  assert.strictEqual(t.ratingNow(), 1350);
  // logging order within a day survives migration (x1 was logged after x2)
  t.active = "son";
  assert.strictEqual(t.ratingNow(), 1300);
  assert.strictEqual(t.chrono(t.myEntries()).map(e => e.id).join(), "x2,x1");
  assert.ok(store["chessProgress.v2"], "v2 saved");
  assert.ok(store["chessProgress.v1"], "v1 kept as backup");
});

test("migration is deterministic, so two devices migrating the same data agree", () => {
  const a = sandbox({ v1: V1 }).t.data, b = sandbox({ v1: V1 }).t.data;
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
});

test("import rejects non-tracker files", () => {
  const { t } = sandbox();
  assert.strictEqual(t.normalize(null), null);
  assert.strictEqual(t.normalize({}), null);
  assert.strictEqual(t.normalize({ profiles: { son: {} } }), null);
  assert.strictEqual(t.normalize({ schemaVersion: 2 }), null);
});

test("v2 records without a profile are dropped", () => {
  const { t } = sandbox();
  const s = t.normalize({ schemaVersion: 2, profiles: [], entries: [{ id: "a", date: "2026-01-02" }, { id: "b", profileId: "dad", date: "2026-01-02" }], goals: [{ text: "x" }] });
  assert.strictEqual(s.entries.length, 1);
  assert.strictEqual(s.entries[0].profileId, "dad");
  assert.strictEqual(s.goals.length, 0);
});

test("v1 import fills in missing lists and drops malformed entries", () => {
  const { t } = sandbox();
  const s = t.normalize({ profiles: { son: { name: "Kid" }, dad: { entries: [{ date: "bad" }, { date: "2026-01-02", rating: "1300", type: "weird" }], goals: [{}] } } });
  assert.strictEqual(s.entries.length, 1);
  assert.strictEqual(s.entries[0].rating, 1300);
  assert.strictEqual(s.entries[0].type, "other");
  assert.strictEqual(s.goals.length, 0);
});

test("v2 data round-trips through normalize unchanged", () => {
  const { t } = sandbox({ v1: V1 });
  const again = t.normalize(json(t.data));
  assert.strictEqual(JSON.stringify(again), JSON.stringify(t.data));
});

test("imported ids and ratings cannot inject HTML", () => {
  const { t, els } = sandbox();
  const evil = '"><img src=x onerror=alert(1)>';
  t.data = t.normalize({ schemaVersion: 2, profiles: [], entries: [{ id: evil, profileId: "son", date: "2026-01-02", rating: evil }], goals: [{ id: evil, profileId: "son", text: "g" }] });
  t.active = "son";
  t.renderEntries(); t.renderGoals();
  assert.ok(!els.entriesWrap.innerHTML.includes("<img"));
  assert.ok(!els.goalList.innerHTML.includes("<img"));
});

// ---------- changes & merging ----------
test("deleting keeps a tombstone with a newer updatedAt", () => {
  const { t } = sandbox();
  t.addEntry({ date: t.daysAgo(1), type: "tactics" });
  const e = t.data.entries[0], before = e.updatedAt;
  t.removeRecord(t.data.entries, e.id);
  assert.strictEqual(t.data.entries.length, 1);
  assert.strictEqual(t.data.entries[0].deleted, true);
  assert.ok(t.data.entries[0].updatedAt > before);
  assert.strictEqual(t.myEntries().length, 0);
});

test("merge: union of both sides, newest change wins per record", () => {
  const { t } = sandbox();
  const base = entry({ id: "same", date: "2026-11-01", notes: "old", updatedAt: iso(1000) });
  const a = { schemaVersion: 2, profiles: [{ id: "son", name: "A", updatedAt: iso(5000) }], entries: [base, entry({ id: "onlyA", date: "2026-11-02" })], goals: [] };
  const b = { schemaVersion: 2, profiles: [{ id: "son", name: "B", updatedAt: iso(9000) }], entries: [{ ...base, notes: "new", updatedAt: iso(2000) }, entry({ id: "onlyB", date: "2026-11-03" })], goals: [] };
  const m = t.mergeData(a, b);
  assert.strictEqual(m.entries.length, 3);
  assert.strictEqual(m.entries.find(e => e.id === "same").notes, "new");
  assert.strictEqual(m.profiles.find(p => p.id === "son").name, "B");
  assert.strictEqual(JSON.stringify(t.mergeData(b, a)), JSON.stringify(t.mergeData(b, a)), "deterministic");
  assert.strictEqual(t.mergeData(b, a).entries.find(e => e.id === "same").notes, "new", "order of arguments doesn't matter");
});

test("merge: a delete on one device is not undone by the other device's older copy", () => {
  const { t } = sandbox();
  const e = entry({ id: "x", date: "2026-11-01", updatedAt: iso(Date.now() - 1000) });
  const deleted = { ...e, deleted: true, updatedAt: iso(Date.now()) };
  const m = t.mergeData({ schemaVersion: 2, profiles: [], entries: [e], goals: [] }, { schemaVersion: 2, profiles: [], entries: [deleted], goals: [] });
  assert.strictEqual(m.entries[0].deleted, true);
});

test("tombstones older than 90 days are purged", () => {
  const { t } = sandbox();
  const old = entry({ date: "2026-01-01", deleted: true, updatedAt: iso(Date.now() - 91 * 864e5) });
  const recent = entry({ date: "2026-01-01", deleted: true, updatedAt: iso(Date.now() - 10 * 864e5) });
  const p = t.purgeTombstones({ schemaVersion: 2, profiles: [], entries: [old, recent], goals: [] });
  assert.strictEqual(p.entries.length, 1);
});

test("reset all tombstones everything so it also reaches other devices", () => {
  const { t } = sandbox({ v1: V1 });
  t.resetAll();
  assert.ok(t.data.entries.every(e => e.deleted));
  assert.ok(t.data.goals.every(g => g.deleted));
  assert.strictEqual(t.profile("son").name, "Son");
});

// ---------- Google Drive sync (fake Drive) ----------
function fakeDrive(initial) {
  const files = {};
  if (initial) files.f1 = JSON.stringify(initial);
  const calls = [];
  const fetch = async (url, opts = {}) => {
    calls.push((opts.method || "GET") + " " + url);
    const ok = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });
    if (url.includes("/upload/") && opts.method === "POST") { files.new1 = opts.body.split("\r\n\r\n")[2].split("\r\n--")[0]; return ok({ id: "new1" }); }
    if (url.includes("/upload/") && opts.method === "PATCH") { const id = url.match(/files\/([^?]+)/)[1]; files[id] = opts.body; return ok({ id }); }
    if (url.includes("alt=media")) { const id = url.match(/files\/([^?]+)/)[1]; return ok(files[id]); }
    if (url.includes("/files?q=")) return ok({ files: Object.keys(files).map(id => ({ id })) });
    if (url.includes("fields=id,trashed")) { const id = url.match(/files\/([^?]+)/)[1]; return files[id] ? ok({ id, trashed: false }) : { ok: false, status: 404 }; }
    return { ok: false, status: 400 };
  };
  return { files, calls, fetch };
}
// The page starts a sync on load when signed in; wait for it to finish.
async function idle(t) { for (let i = 0; i < 200 && (t.syncState.busy || i < 5); i++) await new Promise(r => setImmediate(r)); }
const signedIn = { enabled: true, token: "tok", tokenExp: Date.now() + 3600e3 };

test("sync is hidden without a client id or when opened as a local file", () => {
  assert.strictEqual(sandbox({ clientId: "abc", protocol: "file:" }).els.sync.hidden, true);
  assert.strictEqual(sandbox({ protocol: "https:" }).els.sync.hidden, true);
});

test("first sync creates the Drive file with local data", async () => {
  const drive = fakeDrive();
  const { t } = sandbox({ v1: V1, fetch: drive.fetch, sync: signedIn, clientId: "abc", protocol: "https:" });
  await idle(t);
  assert.strictEqual(t.syncCfg.fileId, "new1");
  assert.strictEqual(JSON.parse(drive.files.new1).entries.length, 3);
});

test("sync merges Drive data with local data and writes the result back", async () => {
  const remote = { schemaVersion: 2, profiles: [{ id: "son", name: "From phone", updatedAt: iso(Date.now()) }], entries: [entry({ id: "phone", date: "2026-12-01" })], goals: [] };
  const drive = fakeDrive(remote);
  const { t } = sandbox({ v1: V1, fetch: drive.fetch, sync: signedIn, clientId: "abc", protocol: "https:" });
  await idle(t);
  assert.strictEqual(t.data.entries.length, 4, "local 3 + phone 1");
  assert.strictEqual(t.profile("son").name, "From phone");
  assert.strictEqual(JSON.parse(drive.files.f1).entries.length, 4);
  assert.strictEqual(t.syncCfg.fileId, "f1");
});

test("sync never overwrites a Drive file it can't read", async () => {
  const drive = fakeDrive();
  drive.files.f1 = "not json at all {";
  const { t, els } = sandbox({ v1: V1, fetch: drive.fetch, sync: signedIn, clientId: "abc", protocol: "https:" });
  await idle(t);
  assert.ok(els.sync.innerHTML.includes("Sync error"));
  assert.strictEqual(drive.files.f1, "not json at all {");
  assert.ok(!drive.calls.some(c => c.startsWith("PATCH")));
});

test("expired sign-in asks to sign in instead of calling Drive", async () => {
  const drive = fakeDrive();
  const { t, els } = sandbox({ v1: V1, fetch: drive.fetch, sync: { enabled: true, token: "tok", tokenExp: Date.now() - 1 }, clientId: "abc", protocol: "https:" });
  await idle(t);
  await t.syncNow();
  assert.strictEqual(drive.calls.length, 0);
  assert.ok(els.sync.innerHTML.includes("Sign in to sync"));
});

test("a change made after syncing is pushed on the next sync", async () => {
  const drive = fakeDrive({ schemaVersion: 2, profiles: [], entries: [], goals: [] });
  const { t } = sandbox({ v1: V1, fetch: drive.fetch, sync: signedIn, clientId: "abc", protocol: "https:" });
  await idle(t);
  t.addGoal("Play 3 rapid games");
  await t.syncNow();
  assert.ok(JSON.parse(drive.files.f1).goals.some(g => g.text === "Play 3 rapid games"));
});

// ---------- Phase 3 ----------
test("old entries with a rating get rating type 'other'; entries without a rating get none", () => {
  const { t } = sandbox({ v1: V1 });
  const rated = t.data.entries.find(e => e.id === "x1");
  assert.strictEqual(rated.ratingType, "other");
  assert.strictEqual(t.data.entries.find(e => e.id === "x2").ratingType, null);
  const s = t.normalize({ schemaVersion: 2, profiles: [], entries: [{ id: "a", profileId: "son", date: "2026-01-02", rating: 1500, ratingType: "blitz" }, { id: "b", profileId: "son", date: "2026-01-02", rating: 1500, ratingType: "weird" }] });
  assert.strictEqual(s.entries[0].ratingType, "blitz");
  assert.strictEqual(s.entries[1].ratingType, "other");
});

test("latest rating per type, most recent type first", () => {
  const { t } = sandbox();
  t.data.entries.push(
    entry({ date: t.daysAgo(5), rating: 1200, ratingType: "rapid" }),
    entry({ date: t.daysAgo(3), rating: 1100, ratingType: "blitz" }),
    entry({ date: t.daysAgo(1), rating: 1250, ratingType: "rapid" }),
    entry({ date: t.daysAgo(1), rating: 1600, ratingType: "puzzle", profileId: "dad" })
  );
  const r = t.ratingsByType();
  assert.strictEqual(r.map(x => x.type + ":" + x.rating).join(), "rapid:1250,blitz:1100");
  assert.strictEqual(t.lastRatingType(), "rapid");
});

test("chart series: one per type, filter by type, compare adds the other player's series", () => {
  const { t } = sandbox();
  t.data.entries.push(
    entry({ date: t.daysAgo(5), rating: 1200, ratingType: "rapid" }),
    entry({ date: t.daysAgo(3), rating: 1100, ratingType: "blitz" }),
    entry({ date: t.daysAgo(1), rating: 1250, ratingType: "rapid" }),
    entry({ date: t.daysAgo(2), rating: 1500, ratingType: "rapid", profileId: "dad" })
  );
  const all = t.chartSeries({ type: "all", compare: false });
  assert.strictEqual(all.map(s => s.type).join(), "rapid,blitz");
  assert.strictEqual(all[0].points.length, 2);
  assert.ok(all[0].points[0].t < all[0].points[1].t, "points placed by date");
  assert.strictEqual(t.chartSeries({ type: "blitz", compare: false }).length, 1);
  const cmp = t.chartSeries({ type: "rapid", compare: true });
  assert.strictEqual(cmp.map(s => s.profileId + (s.dashed ? "-dashed" : "")).join(), "son,dad-dashed");
});

test("weekly targets default, can be set per profile, and survive normalize", () => {
  const { t } = sandbox();
  assert.strictEqual(t.targetsFor("son").games, 3);
  t.setTargets("son", { tactics: "4", games: 5, lessons: -1, minutes: "abc" });
  assert.strictEqual(JSON.stringify(t.targetsFor("son")), JSON.stringify({ tactics: 4, games: 5, lessons: 1, minutes: 120 }));
  assert.strictEqual(t.targetsFor("dad").games, 3);
  const again = t.normalize(json(t.data));
  assert.strictEqual(again.profiles.find(p => p.id === "son").targets.games, 5);
});

test("editing keeps the entry's identity and logging time; undo restores a deleted entry", () => {
  const { t } = sandbox();
  t.addEntry({ date: t.daysAgo(1), type: "game", result: "win", rating: 1300, ratingType: "rapid" });
  const e = t.data.entries[0], created = e.createdAt;
  t.updateRecord(t.data.entries, e.id, { result: "loss", rating: 1290 });
  assert.strictEqual(t.data.entries.length, 1);
  assert.strictEqual(t.data.entries[0].createdAt, created);
  assert.strictEqual(t.ratingNow(), 1290);
  t.removeRecord(t.data.entries, e.id);
  assert.strictEqual(t.myEntries().length, 0);
  const deletedAt = t.data.entries[0].updatedAt;
  t.restoreRecord(t.data.entries, e.id);
  assert.strictEqual(t.myEntries().length, 1);
  assert.ok(!("deleted" in t.data.entries[0]));
  assert.ok(t.data.entries[0].updatedAt > deletedAt, "restore is newer than the delete, so it syncs");
});

test("backup reminder: only with data, without sync, and when no export in 14 days", () => {
  const empty = sandbox().t;
  assert.strictEqual(empty.backupDue(), false);
  const { t } = sandbox({ v1: V1 });
  assert.strictEqual(t.backupDue(), true);
  assert.strictEqual(sandbox({ v1: V1, backup: { lastExport: Date.now() - 2 * 864e5 } }).t.backupDue(), false);
  assert.strictEqual(sandbox({ v1: V1, backup: { lastExport: Date.now() - 20 * 864e5 } }).t.backupDue(), true);
  assert.strictEqual(sandbox({ v1: V1, backup: { snoozeUntil: Date.now() + 864e5 } }).t.backupDue(), false);
  assert.strictEqual(sandbox({ v1: V1, sync: { enabled: true } }).t.backupDue(), false);
});
