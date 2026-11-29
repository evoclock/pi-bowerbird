import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = {
  "Geist-Regular.woff2": "9b2554b1bab7a16b7e592f24a2928776ee337c1038739f6d09be95e16afcd5aa",
  "Geist-Medium.woff2": "5f0af5c55a6853b550e5b70bac054fb70aca977a1d7a3195f5c6953b6b19d553",
  "Geist-SemiBold.woff2": "adde6a779fb07a4fd4b52bc93d61cdcc8e3a466e6216de8ba7a84ff93fe02068",
  "OFL.txt": "021caa749f89fecd7c2e40a50499de29e84d2bc19251659b47d499c2fbfffc17",
};
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("default CLI HTML ships portable Geist assets independently of cwd", () => {
  const out = mkdtempSync(path.join(os.tmpdir(), "bowerbird-fonts-"));
  try {
    const result = spawnSync(process.execPath, [path.join(root, "bin/bowerbird.mjs"), "render", path.join(root, "examples/bowerbird.bower.json"), "--out", out, "--formats", "html"], { cwd: out, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const css = readFileSync(path.join(out, "fonts.css"), "utf8");
    assert.equal((css.match(/@font-face/g) ?? []).length, 3);
    for (const [weight, name] of [[400, "Regular"], [500, "Medium"], [600, "SemiBold"]]) {
      assert.match(css, new RegExp(`font-weight:\\s*${weight}`));
      assert.ok(css.includes(`url("Geist-${name}.woff2") format("woff2")`));
    }
    assert.doesNotMatch(css, /fonts.googleapis.com|fonts.gstatic.com|data:|https?:/);
    for (const [name, expected] of Object.entries(files)) {
      assert.equal(hash(readFileSync(path.join(root, "fonts/geist", name))), expected, name);
      assert.equal(hash(readFileSync(path.join(out, name))), expected, name);
    }
    const pages = readdirSync(out).filter((name) => name.endsWith(".html"));
    assert.equal(pages.length, 2);
    for (const page of pages) {
      const html = readFileSync(path.join(out, page), "utf8");
      assert.match(html, /<link rel="stylesheet" href="fonts\.css">/);
      assert.doesNotMatch(html, /fonts.googleapis.com|fonts.gstatic.com|data:font|data:image|<style\b|<script(?![^>]*\bsrc=)|\sstyle\s*=|\son[a-z]+\s*=/i);
      for (const [, url] of html.matchAll(/(?:href|src)="([^"#]+\.(?:css|js|svg))"/g)) {
        assert.ok(readdirSync(out).includes(decodeURIComponent(url)), url);
      }
    }
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("committed gallery pages have matching local font assets", () => {
  const gallery = path.join(root, "examples/gallery");
  let pages = 0;
  for (const dir of [gallery, ...["expressive", "flat-lr", "flat-td", "iso-lr", "iso-td"].map((name) => path.join(gallery, name))]) {
    for (const name of readdirSync(dir).filter((name) => name.endsWith(".html"))) {
      const html = readFileSync(path.join(dir, name), "utf8");
      assert.match(html, /<link rel="stylesheet" href="fonts\.css">/);
      assert.doesNotMatch(html, /fonts.googleapis.com|fonts.gstatic.com|data:font|data:image|<style\b|<script(?![^>]*\bsrc=)|\sstyle\s*=|\son[a-z]+\s*=/i);
      for (const [, url] of html.matchAll(/(?:href|src)="([^"#]+\.(?:css|js))"/g)) {
        assert.ok(readdirSync(dir).includes(decodeURIComponent(url)), url);
      }
      pages++;
    }
    for (const name of [...Object.keys(files), "fonts.css"]) {
      assert.deepEqual(readFileSync(path.join(dir, name)), readFileSync(path.join(root, "fonts/geist", name)));
    }
  }
  assert.equal(pages, 14);
});

test("missing packaged font fails without publishing partial HTML or using a CDN", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "bowerbird-missing-font-"));
  try {
    for (const name of ["bin", "lib", "themes", "fonts", "package.json"]) cpSync(path.join(root, name), path.join(dir, name), { recursive: true });
    rmSync(path.join(dir, "fonts/geist/Geist-Regular.woff2"));
    const out = path.join(dir, "out");
    const result = spawnSync(process.execPath, [path.join(dir, "bin/bowerbird.mjs"), "render", path.join(root, "examples/bowerbird.bower.json"), "--out", out, "--formats", "html"], { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, 2, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).written, []);
    assert.deepEqual(readdirSync(out), []);
    assert.doesNotMatch(result.stdout + result.stderr, /fonts.googleapis.com|fonts.gstatic.com/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("CLI embed-font remains an opt-in data URL without a CDN", () => {
  const out = mkdtempSync(path.join(os.tmpdir(), "bowerbird-embed-font-"));
  try {
    const result = spawnSync(process.execPath, [path.join(root, "bin/bowerbird.mjs"), "render", path.join(root, "examples/bowerbird.bower.json"), "--out", out, "--formats", "html", "--view", "flat", "--embed-font", path.join(root, "fonts/geist/Geist-Regular.woff2")], { cwd: out, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const html = readFileSync(path.join(out, "bowerbird.html"), "utf8");
    assert.match(html, /data:font\/woff2;base64,/);
    assert.doesNotMatch(html, /fonts.googleapis.com|fonts.gstatic.com|href="fonts\.css"/);
    assert.equal(readdirSync(out).filter((name) => name.startsWith("bowerbird.")).length, 6);
    assert.ok(!readdirSync(out).includes("fonts.css"));
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("npm pack includes Geist WOFF2, CSS and OFL license", () => {
  const result = spawnSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const paths = JSON.parse(result.stdout)[0].files.map((file) => file.path);
  for (const name of [...Object.keys(files), "fonts.css"]) assert.ok(paths.includes(`fonts/geist/${name}`), name);
});
