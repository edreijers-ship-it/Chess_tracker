// Logic tests for chess-progress-tracker.html. Run with: node --test tests/
// Loads the page's <script> into a sandbox with a minimal fake DOM, then checks
// the pure functions (ordering, ranges, rating, import validation, escaping).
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
    classList: { toggle() {} }, addEventListener() {}, getAttribute() { return null; },
    getContext: () => new Proxy({}, { get: () => () => {} }), clientWidth: 600
  };
}
function sandbox(stored) {
  const els = {};
  const store = { "chessProgress.v1": stored ? JSON.stringify(stored) : null };
  const ctx = {
    document: { getElementById: id => (els[id] ||= fakeEl()), body: fakeEl(), createElement: fakeEl },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    window: { addEventListener() {}, devicePixelRatio: 1 },
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    crypto: { randomUUID: () => Math.random().toString(36).slice(2) },
    alert() {}, confirm: () => false, prompt: () => null,
    console, Blob: function () {}, URL: { createObjectURL: () => "", revokeObjectURL() {} }, FileReader: function () {}
  };
  vm.createContext(ctx);
  vm.runInContext(script + "\n;globalThis.__t = { get state() { return state; }, set state(v) { state = v; }, chrono, inRange, ratingNow, normalize, esc, todayStr, daysAgo, streak, weekStats, renderEntries, renderGoals };", ctx);
  return { t: ctx.__t, els };
}
const entry = (o) => Object.assign({ id: Math.random().toString(36).slice(2), type: "tactics", minutes: 15, puzzles: 0, result: null, opp: null, rating: null, notes: "" }, o);

test("current rating uses the entry logged last on the same day, regardless of id", () => {
  const { t } = sandbox();
  const day = t.daysAgo(1);
  t.state.profiles.son.entries.push(entry({ id: "zzz", date: day, rating: 1200 }), entry({ id: "aaa", date: day, rating: 1250 }));
  assert.strictEqual(t.ratingNow(), 1250);
});

test("history is newest first and keeps logging order within a day", () => {
  const { t } = sandbox();
  const d1 = t.daysAgo(2), d2 = t.daysAgo(1);
  const es = [entry({ id: "b", date: d2 }), entry({ id: "z", date: d1 }), entry({ id: "a", date: d2 })];
  t.state.profiles.son.entries.push(...es);
  assert.strictEqual(t.chrono(es).reverse().map(e => e.id).join(), "a,b,z");
});

test("last 7 days covers exactly 7 calendar days and excludes future dates", () => {
  const { t } = sandbox();
  t.state.profiles.son.entries.push(
    entry({ date: t.todayStr() }), entry({ date: t.daysAgo(6) }),
    entry({ date: t.daysAgo(7) }), entry({ date: t.daysAgo(-3) })
  );
  assert.strictEqual(t.inRange(7).length, 2);
});

test("future-dated ratings do not become the current rating", () => {
  const { t } = sandbox();
  t.state.profiles.son.entries.push(entry({ date: t.daysAgo(1), rating: 1100 }), entry({ date: t.daysAgo(-5), rating: 2000 }));
  assert.strictEqual(t.ratingNow(), 1100);
});

test("import rejects non-tracker files", () => {
  const { t } = sandbox();
  assert.strictEqual(t.normalize(null), null);
  assert.strictEqual(t.normalize({}), null);
  assert.strictEqual(t.normalize({ profiles: { son: {} } }), null);
});

test("import fills in missing lists and drops malformed entries", () => {
  const { t } = sandbox();
  const s = t.normalize({ profiles: { son: { name: "Kid" }, dad: { entries: [{ date: "bad" }, { date: "2026-01-02", rating: "1300", type: "weird" }], goals: [{}] } } });
  assert.strictEqual(s.profiles.son.name, "Kid");
  assert.strictEqual(s.profiles.son.entries.length, 0);
  assert.strictEqual(s.profiles.son.goals.length, 0);
  assert.strictEqual(s.profiles.dad.entries.length, 1);
  assert.strictEqual(s.profiles.dad.entries[0].rating, 1300);
  assert.strictEqual(s.profiles.dad.entries[0].type, "other");
  assert.strictEqual(s.profiles.dad.goals.length, 0);
});

test("imported ids and ratings cannot inject HTML", () => {
  const { t, els } = sandbox();
  const evil = '"><img src=x onerror=alert(1)>';
  t.state = t.normalize({ active: "son", profiles: {
    son: { entries: [{ id: evil, date: "2026-01-02", rating: evil }], goals: [{ id: evil, text: "g" }] },
    dad: {}
  } });
  t.renderEntries(); t.renderGoals();
  assert.ok(!els.entriesWrap.innerHTML.includes("<img"));
  assert.ok(!els.goalList.innerHTML.includes("<img"));
});

test("streak counts consecutive days ending today or yesterday", () => {
  const { t } = sandbox();
  t.state.profiles.son.entries.push(entry({ date: t.daysAgo(1) }), entry({ date: t.daysAgo(2) }), entry({ date: t.daysAgo(4) }));
  assert.strictEqual(t.streak(), 2);
});

test("existing saved data still loads", () => {
  const saved = { active: "dad", profiles: { son: { name: "Son", entries: [], goals: [] }, dad: { name: "Dad", entries: [{ id: "1", date: "2026-11-30", type: "game", minutes: 30, result: "draw", opp: 1400, rating: 1350, notes: "ok" }], goals: [] } } };
  const { t } = sandbox(saved);
  assert.strictEqual(t.state.active, "dad");
  assert.strictEqual(t.state.profiles.dad.entries[0].result, "draw");
  assert.strictEqual(t.ratingNow(), 1350);
});
