import { test } from "node:test";
import assert from "node:assert/strict";
import { normalise } from "../lib/model.mjs";
import { layout, gridMetrics } from "../lib/layout.mjs";
import { isoLayout, renderIsoSvg } from "../lib/render-iso.mjs";
import { renderSvg } from "../lib/render-svg.mjs";
import { loadTheme } from "../lib/themes.mjs";

const label = "Validate the input and record the decision before publishing the complete diagram";
const diagram = (direction, grid) => ({
  schema: "bowerbird/v1",
  meta: { title: "Compact diagram", direction, ...(grid && { grid }) },
  nodes: [
    { id: "a", title: "Input", at: [0, 0] },
    { id: "b", title: "Validate", at: [3, 0] },
    { id: "c", title: "Publish", at: [5, 0] },
  ],
  edges: [{ from: "a", to: "b", label }, { from: "b", to: "c" }],
});

for (const direction of ["LR", "TD"]) {
  test(`default tracks compact without changing cells or losing content (${direction})`, () => {
    const model = normalise(diagram(direction));
    const cells = model.nodes.map((n) => n.at);
    const lay = layout(model);
    const iso = isoLayout(model, lay);
    const rects = [...lay.rects.values()];
    const [a, b, c] = rects;
    const cardArea = rects.reduce((area, r) => area + r.w * r.h, 0);
    const width = Math.max(...rects.map((r) => r.x + r.w)) - a.x;
    const height = Math.max(...rects.map((r) => r.y + r.h)) - a.y;
    assert.ok(lay.width <= 1200 && iso.width <= 1200, `flat ${lay.width}, iso ${iso.width}`);
    assert.ok(cardArea / (width * height) >= 0.35);
    assert.deepEqual(model.nodes.map((n) => n.at), cells);
    assert.ok(direction === "LR" ? a.x < b.x && b.x < c.x && a.y === c.y : a.y < b.y && b.y < c.y && a.x === c.x);
    const { gx, gy } = gridMetrics(model);
    assert.ok(gx <= 48 && gy <= 48);
    const e = model.edges[0];
    assert.ok(e._label.lines.length > 1);
    assert.ok(e._points.length > 2, "a tight channel needs a routed label detour");
    assert.equal(e._label.lines.join(" "), label);
    assert.equal(direction === "LR" ? e._points[0][0] : e._points[0][1], direction === "LR" ? a.x + a.w : a.y + a.h);
    assert.equal(direction === "LR" ? e._points.at(-1)[0] : e._points.at(-1)[1], direction === "LR" ? b.x : b.y);
    assert.equal(iso.edges.length, 2);
    assert.equal(iso.labels[0].e.label, label);
    const theme = loadTheme("light");
    for (const svg of [renderSvg(model, lay, { theme }), renderIsoSvg(model, iso, { theme })]) {
      assert.match(svg, /\.bb-label\{font-size:14px/);
      assert.match(svg, /aria-label="Validate the input and record the decision before publishing the complete diagram"/);
      assert.deepEqual([...svg.matchAll(/<tspan [^>]*>([^<]+)<\/tspan>/g)].map((m) => m[1]), e._label.lines);
      assert.equal([...svg.matchAll(/marker-end="url\(#bb-arrow-data\)"/g)].length, 2);
    }
    assert.ok(!iso.warnings.some((w) => /route-fallback|label-clearance|iso-label-overlap/.test(w.code)), JSON.stringify(iso.warnings));
  });

  test(`authored grid retains sparse tracks and channels (${direction})`, () => {
    const model = normalise(diagram(direction, { col: 340, row: 230, gap: [80, 64] }));
    const lay = layout(model);
    const a = lay.rects.get("a"), c = lay.rects.get("c");
    const { pitchX, pitchY } = gridMetrics(model);
    assert.ok(Math.abs((direction === "LR" ? c.x - a.x - 5 * pitchX : c.y - a.y - 5 * pitchY)) < 1e-6);
    assert.equal(a.w, 260);
    assert.equal(a.h, 166);
    assert.equal(model.edges.length, 2);
    const svg = renderSvg(model, lay, { theme: loadTheme("light") });
    assert.ok(svg.includes(`>${label}</text>`), "authored label channels retain one-line labels");
  });
}

test("keeps tracks covered by a spanning card and by a node on any row", () => {
  const raw = diagram("LR");
  raw.nodes[0].span = [2, 1];
  raw.nodes.push({ id: "d", title: "Other row", at: [2, 1] });
  raw.edges = [];
  const model = normalise(raw);
  const { rects } = layout(model);
  const { pitchX } = gridMetrics(model);
  assert.equal(rects.get("a").w, 256 + pitchX);
  assert.equal(rects.get("d").x - rects.get("a").x, 2 * pitchX);
  assert.equal(rects.get("b").x - rects.get("d").x, pitchX);
  assert.equal(rects.get("c").x - rects.get("b").x, pitchX);
});
