import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "../lib/export.mjs";

// Usage: node scripts/externalize-gallery.mjs --base <revision> [--write]
const root = fileURLToPath(new URL("../", import.meta.url));
const baseAt = process.argv.indexOf("--base");
assert.ok(baseAt >= 0, "--base must identify the pre-externalization gallery revision");
const base = process.argv[baseAt + 1];
const write = process.argv.includes("--write");
const scratch = mkdtempSync(path.join(os.tmpdir(), "bowerbird-gallery-assets-"));
let pages = 0;
const publish = (file, content) => {
  if (write) writeFileSync(path.join(root, file), content);
  else assert.equal(readFileSync(path.join(root, file), "utf8"), content, file);
};
try {
  for (const mode of ["flat-lr", "flat-td", "iso-lr", "iso-td", "expressive"]) {
    const dir = `examples/gallery/${mode}`;
    for (const page of readdirSync(path.join(root, dir)).filter((name) => name.endsWith(".html"))) {
      const name = page.slice(0, -5);
      const original = execFileSync("git", ["show", `${base}:${dir}/${page}`], { cwd: root, encoding: "utf8" });
      const result = await build(path.join(root, `examples/${name}.bower.json`), {
        outDir: scratch, formats: ["html"], view: mode.startsWith("iso") ? "iso" : "flat",
        direction: mode.endsWith("td") ? "TD" : "LR", style: mode === "expressive" ? "expressive" : "restrained", repoRoot: root,
      });
      for (const file of result.written.filter((file) => /\.viewer\.(css|js)$|\.minimap\.[\w-]+\.svg$/.test(file))) {
        publish(`${dir}/${path.basename(file)}`, readFileSync(file, "utf8"));
      }
      assert.equal((original.match(/<style>/g) ?? []).length, 2, page);
      assert.equal((original.match(/<script\b/g) ?? []).length, 2, page);
      let styles = 0;
      const updated = original.replace(/<style>[\s\S]*?<\/style>/g, () => ++styles === 1
        ? `<link rel="stylesheet" href="${name}.viewer.css">` : "")
        .replace(/<script type="application\/json" id="bb-standalone-css">[\s\S]*?<\/script>/, "")
        .replace(/<script>[\s\S]*?<\/script>/, `<script src="${name}.viewer.js" defer></script>`)
        .replaceAll('style="stroke-dasharray:none"', 'stroke-dasharray="none"');
      assert.doesNotMatch(updated, /<style\b|<script(?![^>]*\bsrc=)|\sstyle\s*=|\son[a-z]+\s*=|data:image/i);
      publish(`${dir}/${page}`, updated);
      pages++;
    }
  }
  const index = "examples/gallery/index.html";
  const original = execFileSync("git", ["show", `${base}:${index}`], { cwd: root, encoding: "utf8" });
  const css = original.match(/<style>([\s\S]*?)<\/style>/)[1];
  const js = original.match(/<script>([\s\S]*?)<\/script>/)[1];
  publish("examples/gallery/index.viewer.css", css);
  publish("examples/gallery/index.viewer.js", js);
  publish(index, original.replace(/<style>[\s\S]*?<\/style>/, '<link rel="stylesheet" href="index.viewer.css">')
    .replace(/<script>[\s\S]*?<\/script>/, '<script src="index.viewer.js" defer></script>'));
  console.log(`${pages + 1} gallery pages ${write ? "externalized" : "verified"}; only style/script tags and glow dash presentation attributes changed`);
} finally { rmSync(scratch, { recursive: true, force: true }); }
