// Checks for the installable-app files (manifest, service worker, icons).
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");

test("manifest is valid and its icons exist", () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
  assert.strictEqual(m.display, "standalone");
  assert.ok(fs.existsSync(path.join(root, m.start_url)));
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(root, i.src)), i.src);
  assert.ok(m.icons.some(i => i.sizes === "192x192") && m.icons.some(i => i.sizes === "512x512"));
});

test("service worker caches only files that exist", () => {
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  new Function(sw); // parses
  const shell = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  for (const f of shell) if (f !== "./") assert.ok(fs.existsSync(path.join(root, f)), f);
});

test("page links the manifest and apple touch icon", () => {
  const html = fs.readFileSync(path.join(root, "chess-progress-tracker.html"), "utf8");
  assert.ok(html.includes('rel="manifest" href="manifest.webmanifest"'));
  assert.ok(fs.existsSync(path.join(root, "icons/apple-touch-icon.png")));
});
