import { test } from "node:test";
import assert from "node:assert/strict";
import { normalise } from "../lib/model.mjs";
import { layout } from "../lib/layout.mjs";
import { renderSvg } from "../lib/render-svg.mjs";
import { isoLayout, renderIsoSvg } from "../lib/render-iso.mjs";
import { loadTheme } from "../lib/themes.mjs";

const raw = {
  schema: "bowerbird/v1",
  meta: { title: "Arrow routes", statusTracking: true, grid: { col: 180, row: 150, gap: 60 } },
  categories: { sage: { label: "Service" } },
  nodes: [
    { id: "source", title: "Source", at: [0, 0], category: "sage", status: "implemented" },
    { id: "target", title: "Target", at: [1, 0], category: "sage", status: "implemented" },
    { id: "control", title: "Control", at: [0, 1], category: "sage", status: "partial" },
    { id: "failure", title: "Failure", at: [1, 1], category: "sage", status: "planned" },
  ],
  edges: [
    { from: "source", to: "target", kind: "data" },
    { from: "source", to: "control", kind: "control" },
    { from: "target", to: "failure", kind: "failure" },
  ],
};
const attr = (s, name) => s.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
const rule = (svg, selector) => [...svg.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter((m) => m[1].trim() === selector).map((m) => m[2]).join(";");
const property = (css, name) => [...css.matchAll(new RegExp(`(?:^|;)${name}:([^;]+)`, "g"))].at(-1)?.[1];

for (const style of ["restrained", "expressive"]) {
  for (const view of ["flat", "iso"]) {
    for (const direction of ["LR", "TD"]) {
      for (const theme of ["light", "dark"]) {
        test(`${style} ${view} ${direction} ${theme} keeps arrows legible and port-aligned`, () => {
          const m = normalise({ ...raw, meta: { ...raw.meta, style, direction, lightFlatFill: "filled" } });
          const lay = layout(m);
          const geometry = view === "iso" ? isoLayout(m, lay) : lay;
          const svg = (view === "iso" ? renderIsoSvg : renderSvg)(m, geometry, { theme: loadTheme(theme), style });
          assert.equal(Number(property(rule(svg, ".bb-edge"), "stroke-width")), 2.8, "Stroke: node arrows are 2.8 CSS px at 1:1");
          for (const kind of ["data", "control", "failure"]) {
            const override = property(rule(svg, `.bb-edge.${kind}`), "stroke-width");
            assert.equal(Number(override ?? property(rule(svg, ".bb-edge"), "stroke-width")), 2.8, `${kind} stroke does not override the floor`);
            const marker = [...svg.matchAll(/<marker\b([^>]*)>([\s\S]*?)<\/marker>/g)]
              .find((match) => attr(match[1], "id") === `bb-arrow-${kind}`);
            assert.ok(marker, `${kind} has a marker`);
            assert.equal(attr(marker[1], "markerUnits"), "userSpaceOnUse", "Arrowhead: dimensions do not multiply by stroke");
            const box = attr(marker[1], "viewBox").split(/\s+/).map(Number);
            const xy = attr(marker[2], "d").match(/-?\d*\.?\d+/g).map(Number);
            const xs = xy.filter((_, i) => i % 2 === 0), ys = xy.filter((_, i) => i % 2 === 1);
            const scale = Math.min(Number(attr(marker[1], "markerWidth")) / box[2], Number(attr(marker[1], "markerHeight")) / box[3]);
            assert.ok((Math.max(...xs) - Math.min(...xs)) * scale >= 10, "Arrowhead width >=10 CSS px");
            assert.ok((Math.max(...ys) - Math.min(...ys)) * scale >= 8, "Arrowhead height >=8 CSS px");
            assert.equal(Number(attr(marker[1], "refX")), Math.max(...xs), "Port: arrow tip has no forward overhang");
            assert.equal(Number(attr(marker[1], "refY")), 5);
            assert.equal(attr(marker[1], "orient"), "auto-start-reverse");
          }
          const edges = [...svg.matchAll(/<path\b[^>]*marker-end="url\(#bb-arrow-([^)]*)\)"[^>]*>/g)];
          assert.equal(edges.length, m.edges.length, "Preserve: no missing design edges");
          edges.forEach((match, i) => {
            if (view === "flat") {
              assert.equal(attr(match[0], "data-from"), m.edges[i].from);
              assert.equal(attr(match[0], "data-to"), m.edges[i].to);
            }
            assert.equal(match[1], m.edges[i].kind);
            const end = attr(match[0], "d").match(/L (-?[\d.]+) (-?[\d.]+)$/).slice(1).map(Number);
            const point = view === "iso" ? geometry.edges[i].points.at(-1) : m.edges[i]._points.at(-1);
            assert.deepEqual(end, point.map((n) => Math.round(n * 10) / 10), "Port: routed endpoint unchanged");
          });
          assert.equal(property(rule(svg, ".bb-edge.control"), "stroke-dasharray"), style === "restrained" ? "3 4" : "6 6");
          assert.equal(property(rule(svg, ".bb-edge.failure"), "stroke-dasharray"), style === "restrained" ? ".1 4.5" : "3 5");
          const failure = property(rule(svg, ".bb-edge.failure"), "stroke");
          const arrowFailure = property(rule(svg, ".bb-arrow.failure"), "fill");
          assert.ok(failure && failure === arrowFailure, "Preserve: failure shaft and head retain their shared colour");
          assert.match(rule(svg, ".bb-node.status-planned .bb-node-box"), /stroke-dasharray:/, "Preserve: planned outlines stay dashed");
        });
      }
    }
  }
}
