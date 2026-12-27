// Real-browser check of the HTML viewer's navigation: drags with real mouse
// input, then exercises zoom, fit, 100%, wheel zoom, and node clicks. Unit
// tests could not catch "controls stop working after panning"; this does.
// Skips when Chrome is not installed (e.g. Linux CI without a browser).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import os from "node:os";
import { createServer } from "node:http";
import { once } from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "../lib/export.mjs";
import { writeComposition } from "../lib/composition.mjs";

const CHROME = process.env.CHROME_BIN ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withBrowser(fn) {
  const scratch = process.env.TMPDIR ?? os.tmpdir();
  const port = 9300 + Math.floor(Math.random() * 500);
  const profile = mkdtempSync(path.join(scratch, "chrome-prof-"));
  const chrome = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
  const exited = once(chrome, "exit");
  try {
    let wsUrl;
    for (let i = 0; i < 150 && !wsUrl; i++) {
      try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch {}
      if (!wsUrl) await sleep(200);
    }
    assert.ok(wsUrl, "chrome did not start");
    const ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    let id = 0;
    const waiting = new Map();
    const events = [];
    ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (d.method) events.push(d); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } });
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    send.events = events;
    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
    try { await fn(send); } finally {
      await Promise.race([send("Browser.close"), exited]);
      await exited;
      ws.close();
    }
  } finally {
    if (chrome.exitCode === null) chrome.kill();
    await exited;
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

test("reading scale preserves the text floor and Fit remains an explicit overview", { skip: !existsSync(CHROME) && "Chrome not installed" }, async () => {
  const scratch = path.join(repo, "deprecated");
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(path.join(scratch, "reading-scale-"));
  const input = path.join(repo, "examples", "bowerbird.bower.json");
  const pages = [];
  try {
    for (const view of ["flat", "iso"]) for (const direction of ["LR", "TD"]) for (const style of ["restrained", "expressive"]) {
      const outDir = path.join(dir, `${view}-${direction}-${style}`);
      const { notices } = await build(input, { outDir, formats: ["html"], view, direction, style, defaultTheme: "light", lightFlatFill: "filled" });
      pages.push({ url: `file://${outDir}/bowerbird.html`, warning: notices?.find((w) => w.code === "text-below-fit-floor") });
    }
    const small = path.join(dir, "small.bower.json");
    writeFileSync(small, JSON.stringify({ schema: "bowerbird/v1", meta: { title: "Small" }, nodes: [{ id: "one", at: [0, 0], type: "Node", title: "One", lines: ["Short copy"] }], edges: [] }));
    const smallBuild = await build(small, { outDir: dir, formats: ["html", "svg"], view: "flat", defaultTheme: "light", lightFlatFill: "filled" });
    assert.ok(!smallBuild.notices?.some((w) => w.code === "text-below-fit-floor"));
    pages.push({ url: `file://${dir}/small.html`, fits: true });
    await withBrowser(async (send) => {
      const evaluate = async (expression) => {
        const { result } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
        assert.equal(result.exceptionDetails, undefined, JSON.stringify(result.exceptionDetails));
        return result.result.value;
      };
      await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      for (const { url, warning, fits } of pages) {
        const loaded = send.events.length;
        await send("Page.navigate", { url });
        for (let i = 0; i < 100 && !send.events.slice(loaded).some((e) => e.method === "Page.loadEventFired"); i++) await sleep(20);
        const metrics = `(() => {
          const svg = document.querySelector('#viewport svg');
          const size = (selector) => Math.min(...Array.from(svg.querySelectorAll(selector), (text) => parseFloat(getComputedStyle(text).fontSize) * Math.hypot(text.getScreenCTM().c, text.getScreenCTM().d)));
          const overlaps = [...svg.querySelectorAll('.iso-tag,.bb-zone-group')].some((group) => {
            const [first, second] = group.querySelectorAll('text');
            if (!second) return false;
            const a = first.getBBox(), b = second.getBBox();
            return a.y + a.height > b.y + 1;
          });
          return { title: size('text.bb-title,text.bb-node-title,text.bb-zone-title'), info: size('text:not(.bb-title,.bb-node-title,.bb-zone-title),text tspan.bb-meter-unit,text tspan.bb-meter-big'), filled: document.documentElement.dataset.lightFlatFill, minimap: getComputedStyle(document.querySelector('#minimap')).pointerEvents !== 'none', overlaps };
        })()`;
        const reading = await evaluate(metrics);
        assert.equal(reading.filled, "filled", url);
        assert.ok(reading.title >= 18 && reading.info >= 14, `${url}: reading sizes ${JSON.stringify(reading)}`);
        assert.equal(reading.overlaps, false, `${url}: headings and kickers have separate lines`);
        assert.equal(reading.minimap, !fits, `${url}: reading mode shows the minimap only when needed`);
        if (!fits) assert.match(warning?.message ?? "", /1200 × 640/);
        const overview = await evaluate(`document.querySelector('#zoom-fit').click(); ${metrics}`);
        if (fits) assert.deepEqual(overview, reading, `${url}: an already readable fit stays fitted`);
        else assert.ok(overview.title < reading.title && overview.info < reading.info, `${url}: explicit Fit zooms out`);
      }
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("viewer controls keep working after panning (flat and iso)", { skip: !existsSync(CHROME) && "Chrome not installed" }, async () => {
  const scratch = path.join(repo, "deprecated");
  mkdirSync(scratch, { recursive: true });
  const out = mkdtempSync(path.join(scratch, "test-out-"));
  const file = path.join(repo, "examples", "bowerbird.bower.json");
  const pages = [];
  for (const view of ["flat", "iso"]) {
    const dir = path.join(out, view);
    await build(file, { outDir: dir, formats: ["html"], view, repoRoot: repo });
    pages.push(path.join(dir, "bowerbird.html"));
  }
  await withBrowser(async (send) => {
    const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true })).result.result.value;
    const mouse = (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...extra });
    const state = () => evalJs(`({ level: document.getElementById("zoom-level").textContent, t: document.getElementById("viewport").style.transform, scroll: document.getElementById("stage").scrollLeft + "," + document.getElementById("stage").scrollTop, drawer: !document.getElementById("drawer").hidden })`);
    const centre = (sel) => evalJs(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const click = async (sel) => { const p = await centre(sel); await mouse("mousePressed", p.x, p.y); await mouse("mouseReleased", p.x, p.y); await sleep(100); };
    const drag = async (x, y, dx, dy) => {
      await mouse("mousePressed", x, y);
      for (let i = 1; i <= 8; i++) await mouse("mouseMoved", x + (dx * i) / 8, y + (dy * i) / 8, { buttons: 1 });
      await mouse("mouseReleased", x + dx, y + dy);
      await sleep(100);
    };

    for (const page of pages) {
      await send("Page.navigate", { url: `file://${page}` });
      await sleep(1200);
      await click("#zoom-fit");
      const fitted = await state();
      const stage = await centre("#stage");
      await click("#zoom-in");
      await drag(stage.x - 100, stage.y, 260, 140);
      const panned = await state();
      assert.notEqual(panned.t, fitted.t, `${page}: drag should pan`);
      await click("#zoom-in");
      assert.notEqual((await state()).level, panned.level, `${page}: zoom in after drag`);
      await click("#zoom-fit");
      const refit = await state();
      assert.equal(refit.t, fitted.t, `${page}: fit after drag restores the fitted view`);
      await drag(stage.x, stage.y + 50, -180, -90);
      await click("#zoom-level");
      assert.equal((await state()).level, "100%", `${page}: 100% after drag`);
      await click("#zoom-fit");
      await click(".bb-node[tabindex]");
      const opened = await state();
      assert.equal(opened.drawer, true, `${page}: node click opens details`);
      assert.equal(opened.scroll, "0,0", `${page}: stage never scrolls`);
      // Why: outside clicks must dismiss details without breaking X or node reopening.
      await click("#details-h");
      assert.equal((await state()).drawer, false, `${page}: outside click dismisses details`);
      await click(".bb-node[tabindex]");
      assert.equal((await state()).drawer, true, `${page}: node reopens after outside click`);
      await click("#drawer-close");
      assert.equal((await state()).drawer, false, `${page}: X dismisses details`);
      await click("#theme");
      await click(".bb-node[tabindex]");
      assert.equal((await state()).drawer, true, `${page}: light node opens details`);
      await click("#details-h");
      assert.equal((await state()).drawer, false, `${page}: light outside click dismisses details`);
      await click(".bb-node[tabindex]");
      await click("#drawer-close");
      assert.equal((await state()).drawer, false, `${page}: light X dismisses details`);
      if (page.includes("/flat/")) {
        // Why: the real toolbar toggles only the flat light node plane, not the category indicator or dark plane.
        const fill = () => evalJs(`getComputedStyle(document.querySelector(".bb-node.cat-sage .bb-node-box")).fill`);
        const dot = () => evalJs(`getComputedStyle(document.querySelector(".bb-node.cat-sage .bb-mark")).fill`);
        const dotsFill = await fill(), dotsMark = await dot();
        await click("#light-flat-fill");
        assert.notEqual(await fill(), dotsFill, `${page}: filled changes light node plane`);
        assert.equal(await dot(), dotsMark, `${page}: indicator is unchanged`);
        await click("#light-flat-fill");
        assert.equal(await fill(), dotsFill, `${page}: dots-only restores the neutral plane`);
      } else assert.equal(await evalJs(`document.getElementById("light-flat-fill") === null`), true);
      assert.equal(await evalJs(`document.documentElement.dataset.theme`), "light");
    }
  });
});

// Why: an attached composition file must switch diagrams by node click and return without loading another file.
test("standalone composition switches groups and returns in one browser document", { skip: !existsSync(CHROME) && "Chrome not installed" }, async () => {
  const scratch = path.join(repo, "deprecated");
  mkdirSync(scratch, { recursive: true });
  const out = mkdtempSync(path.join(scratch, "composition-browser-"));
  const file = path.join(repo, "examples/bowerbird.bower.json");
  await writeComposition(file, out, "0123456789abcdef0123456789abcdef01234567");
  const attached = Object.fromEntries(["flat", "iso"].map((view) => {
    const dir = mkdtempSync(path.join(scratch, "composition-attached-"));
    const file = path.join(dir, `composition.${view}.html`);
    copyFileSync(path.join(out, `composition.${view}.html`), file);
    return [view, file];
  }));
  await withBrowser(async (send) => {
    const evalJs = async (expression) => {
      const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      assert.equal(result.result.exceptionDetails, undefined, JSON.stringify(result.result.exceptionDetails));
      return result.result.result.value;
    };
    for (const view of ["flat", "iso"]) {
      await send("Page.navigate", { url: `file://${attached[view]}` });
      await sleep(1100);
      assert.equal(await evalJs(`document.querySelector('#composition-frame').hidden`), true);
      // Why: the standalone overview and each isolated group open light and filled; controls remain reversible.
      assert.equal(await evalJs(`document.documentElement.dataset.theme + '/' + document.documentElement.dataset.lightFlatFill`), "light/filled");
      assert.equal(await evalJs(`document.getElementById('theme').click(); document.documentElement.dataset.theme`), "dark");
      assert.equal(await evalJs(`document.getElementById('theme').click(); document.documentElement.dataset.theme`), "light");
      if (view === "flat") {
        assert.equal(await evalJs(`document.getElementById('light-flat-fill').click(); document.documentElement.dataset.lightFlatFill`), "dots");
        assert.equal(await evalJs(`document.getElementById('light-flat-fill').click(); document.documentElement.dataset.lightFlatFill`), "filled");
      }
      for (const [group, member] of [["author", "agent"], ["engine", "model"], ["render", "html"]]) {
        assert.equal(await evalJs(`document.querySelector('#stage .bb-node[data-id="${group}"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); document.querySelector('#composition-frame').hidden`), false);
        await sleep(500);
        assert.equal(await evalJs(`Boolean(document.querySelector('#composition-frame').contentDocument.querySelector('#detail-${member}'))`), true);
        assert.equal(await evalJs(`document.querySelector('#composition-frame').contentDocument.documentElement.dataset.theme + '/' + document.querySelector('#composition-frame').contentDocument.documentElement.dataset.lightFlatFill`), "light/filled");
        assert.equal(await evalJs(`(() => { const doc = document.querySelector('#composition-frame').contentDocument; doc.getElementById('theme').click(); return doc.documentElement.dataset.theme; })()`), "dark");
        assert.equal(await evalJs(`(() => { const doc = document.querySelector('#composition-frame').contentDocument; doc.getElementById('theme').click(); return doc.documentElement.dataset.theme; })()`), "light");
        if (view === "flat") {
          const plane = `document.querySelector('#composition-frame').contentDocument.defaultView.getComputedStyle(document.querySelector('#composition-frame').contentDocument.querySelector('.bb-node .bb-node-box')).fill`;
          const filled = await evalJs(plane);
          assert.equal(await evalJs(`(() => { const doc = document.querySelector('#composition-frame').contentDocument; doc.getElementById('light-flat-fill').click(); return doc.documentElement.dataset.lightFlatFill; })()`), "dots");
          assert.notEqual(await evalJs(plane), filled);
          assert.equal(await evalJs(`(() => { const doc = document.querySelector('#composition-frame').contentDocument; doc.getElementById('light-flat-fill').click(); return doc.documentElement.dataset.lightFlatFill; })()`), "filled");
          assert.equal(await evalJs(plane), filled);
        }
        assert.equal(await evalJs(`Boolean(document.querySelector('#composition-frame').contentDocument.querySelector('#viewport').style.transform)`), true);
        assert.equal(await evalJs(`document.querySelector('#composition-back').click(); document.querySelector('#composition-frame').hidden && !document.querySelector('.page').hidden`), true);
        assert.equal(await evalJs(`location.href.endsWith('composition.${view}.html')`), true);
      }
    }
  });
});

const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; media-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'";

test("default viewer works under a strict same-origin CSP at desktop and mobile widths", { skip: !existsSync(CHROME) && "Chrome not installed" }, async () => {
  const out = mkdtempSync(path.join(os.tmpdir(), "bowerbird-csp-"));
  const server = createServer((req, res) => {
    try {
      if (req.url === "/favicon.ico") { res.writeHead(204); res.end(); return; }
      const pathname = new URL(req.url, "http://localhost").pathname;
      const file = pathname.startsWith("/gallery/") ? path.join(repo, "examples", pathname) : path.join(out, path.basename(pathname));
      const type = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2" }[path.extname(file)];
      const content = readFileSync(file);
      res.writeHead(200, { "Content-Security-Policy": CSP, "Content-Type": type ?? "text/plain" });
      res.end(content);
    } catch { res.writeHead(404); res.end(); }
  });
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    await withBrowser(async (send) => {
      await send("Log.enable");
      await send("Runtime.enable");
      await send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.clear(); window.cspViolations = []; document.addEventListener('securitypolicyviolation', e => cspViolations.push({ directive: e.violatedDirective, blocked: e.blockedURI }));` });
      const evaluate = async (expression) => {
        const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
        assert.equal(result.result.exceptionDetails, undefined, JSON.stringify(result.result.exceptionDetails));
        return result.result.result.value;
      };
      for (const style of ["restrained", "expressive"]) {
        await build(path.join(repo, "examples/bowerbird.bower.json"), { outDir: out, formats: ["html"], style });
        await send("Network.enable");
        await send("Network.setCacheDisabled", { cacheDisabled: true });
        for (const view of ["flat", "iso"]) for (const width of [1400, 390]) {
          await send("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
          send.events.length = 0;
          await send("Page.navigate", { url: `${origin}/bowerbird.${view}.html?style=${style}&w=${width}` });
          await sleep(900);
          await evaluate(`document.fonts.ready`);
          const before = await evaluate(`(() => {
            const image = document.getElementById('minimap-img');
            const font = [...document.fonts].find(f => f.family === 'Geist' && f.weight === '400');
            return { violations: cspViolations, margin: getComputedStyle(document.body).margin, position: getComputedStyle(document.querySelector('.toolbar')).position,
              font: font?.status, loaded: document.fonts.check('15px Geist'), src: image.src, imageLoaded: image.complete && image.naturalWidth > 0,
              theme: document.documentElement.dataset.theme, zoom: document.getElementById('viewport').style.transform,
              glowDashes: [...document.querySelectorAll('.bb-edge-glow')].map(path => getComputedStyle(path).strokeDasharray) };
          })()`);
          assert.deepEqual(before.violations, []);
          assert.equal(before.margin, "0px");
          assert.equal(before.position, "sticky");
          assert.equal(before.font, "loaded");
          assert.equal(before.loaded, true);
          assert.ok(before.src.startsWith(origin + "/") && !before.src.startsWith("data:"));
          assert.equal(before.imageLoaded, true);
          assert.ok(before.zoom.includes("scale("));
          assert.ok(before.glowDashes.every(dash => dash === "none"), "expressive glow paths stay solid");
          await evaluate(`document.getElementById('theme').click()`);
          await sleep(200);
          assert.notEqual(await evaluate(`document.documentElement.dataset.theme`), before.theme);
          assert.match(await evaluate(`document.getElementById('minimap-img').src`), /\.light\.svg$/);
          if (style === "restrained" && view === "flat") {
            const fill = await evaluate(`getComputedStyle(document.querySelector('.bb-node.cat-sage .bb-node-box')).fill`);
            await evaluate(`document.getElementById('light-flat-fill').click()`);
            await sleep(150);
            assert.notEqual(await evaluate(`getComputedStyle(document.querySelector('.bb-node.cat-sage .bb-node-box')).fill`), fill);
            assert.match(await evaluate(`document.getElementById('minimap-img').src`), /\.light-filled\.svg$/);
          }
          await evaluate(`window.exportClicks = []; window.exportBlobs = [];
            HTMLAnchorElement.prototype.click = function () { exportClicks.push({ href: this.href, name: this.download }); };
            const originalToBlob = HTMLCanvasElement.prototype.toBlob;
            HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
              return originalToBlob.call(this, async blob => {
                const bitmap = await createImageBitmap(blob);
                exportBlobs.push({ type: blob.type, size: blob.size, pixels: [bitmap.width, bitmap.height] });
                bitmap.close();
                callback(blob);
              }, ...args);
            };
            const select = document.getElementById('export');
            select.value = 'svg'; select.dispatchEvent(new Event('change'));
            select.value = 'png'; select.dispatchEvent(new Event('change'));
            select.value = 'webp'; select.dispatchEvent(new Event('change'));`);
          for (let attempt = 0; attempt < 50 && await evaluate(`exportClicks.length`) < 3; attempt++) await sleep(100);
          const exports = await evaluate(`({ clicks: exportClicks, blobs: exportBlobs })`);
          assert.equal(exports.clicks.length, 3);
          assert.ok(exports.clicks[0].href.startsWith(origin + "/"));
          assert.deepEqual(exports.blobs.map(blob => blob.type).sort(), ["image/png", "image/webp"]);
          assert.ok(exports.blobs.every(blob => blob.size > 100));
          const native = await evaluate(`(() => { const { width, height } = document.querySelector('#viewport svg').viewBox.baseVal; return [width, height]; })()`);
          for (const blob of exports.blobs) assert.deepEqual(blob.pixels, native.map(n => Math.ceil(n * 3)), blob.type);
          assert.deepEqual(await evaluate(`[...document.querySelectorAll('#export option')].slice(-2).map(o => o.textContent)`), ["PNG (3×)", "WebP (3×)"]);
          assert.deepEqual(await evaluate(`cspViolations`), []);
          const loadedUrls = send.events.filter(event => event.method === "Network.responseReceived").map(event => event.params.response.url);
          assert.ok(loadedUrls.some(url => url.endsWith('/fonts.css')));
          assert.ok(loadedUrls.some(url => url.endsWith('/Geist-Regular.woff2')));
          const errors = send.events.filter(e => e.method === "Runtime.exceptionThrown" || (e.method === "Log.entryAdded" && (e.params.entry.source === "security" || e.params.entry.level === "error")));
          assert.deepEqual(errors, []);
          console.log(JSON.stringify({ style, view, width, ...before, themeToggle: true, exports: exports.blobs }));
        }
      }
      for (const mode of ["flat-lr", "flat-td", "iso-lr", "iso-td", "expressive"]) {
        for (const name of mode === "expressive" ? ["bowerbird"] : ["bowerbird", "pi-packages", "proposal-to-merge"]) {
          send.events.length = 0;
          await send("Page.navigate", { url: `${origin}/gallery/${mode}/${name}.html` });
          await sleep(300);
          const selector = mode.startsWith("iso") ? ".iso-roof" : ".bb-node-box";
          const fill = await evaluate(`getComputedStyle(document.querySelector('${selector}')).fill`);
          await evaluate(`document.getElementById('theme').click()`);
          await sleep(200);
          assert.notEqual(await evaluate(`getComputedStyle(document.querySelector('${selector}')).fill`), fill, `${mode}/${name}: light palette applies`);
          assert.equal(await evaluate(`document.getElementById('minimap-img').complete && document.getElementById('minimap-img').naturalWidth > 0`), true);
          assert.deepEqual(await evaluate(`cspViolations`), []);
          assert.deepEqual(send.events.filter(e => e.method === "Runtime.exceptionThrown" || e.method === "Log.entryAdded" && e.params.entry.source === "security"), []);
        }
      }
      await send("Page.navigate", { url: `${origin}/gallery/index.html` });
      await sleep(300);
      assert.equal(await evaluate(`document.querySelectorAll('figure').length`), 12);
      assert.equal(await evaluate(`document.getElementById('t').click(); document.documentElement.dataset.theme`), "light");
      assert.deepEqual(await evaluate(`cspViolations`), []);
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(out, { recursive: true, force: true });
  }
});
