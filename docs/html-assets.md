# Same-origin HTML assets

Default interactive HTML supports a strict CSP that allows only same-origin style, script, font, and image. Serve the HTML and all sibling assets together.

## Design

`renderHtmlBundle(model, layout, options)` returns `{ html, assets }`. The assets object maps sibling filenames to text. `renderHtml()` retains its string-returning interface for markup consumers. `build()` stages the complete bundle through its existing publication and rollback path.

![Same-origin asset flow](models/html-assets.svg)

[Diagram source](models/html-assets.bower.json). Regenerate it with `bowerbird render docs/models/html-assets.bower.json --out <directory> --view flat --formats svg`.

The stylesheet combines page rules and every style block extracted from the interactive SVG. Both themes and flat light fill variants retain their existing selectors. SVG definitions and geometry stay in the page. SVG presentation attributes replace inline dash styles.

The external script selects dark, light, or light-filled sibling SVGs for the minimap and raster export. SVG download reads that same file. There is no CSS JSON payload, runtime style injection, or data image in the default viewer. Standalone SVG and command-line raster rendering retain their own document styles.

Per-page filenames avoid collisions when models or palettes differ. A shared stylesheet was rejected because its diagram category rules vary. Fetching CSS JSON was rejected because static SVG images also solve minimap and canvas export without asynchronous viewer initialization.

`--embed-font` remains opt-in. Its inline font style and data font do not satisfy `style-src 'self'; font-src 'self'`. Default output uses the packaged `fonts.css` and WOFF2 files. Existing standalone composition attachments remain self-contained, with inline resources, and are not strict-CSP documents.

## Verification contract

Both flat and iso HTML must have no style elements, style attributes, inline script, event-handler attributes, data fonts, data images, or external font service. Chrome must load all resources with the exact restrictive CSP, apply page CSS and Geist Regular, run theme/fill controls, and load a same-origin minimap at desktop and 390-pixel widths. Existing navigation and composition checks remain applicable.

The prebuild `HtmlAssets` model checks complete staged bundles and image availability, origin, and palette selection across two themes and two fill settings. It assumes successful bundle publication and omits filesystem failures and browser enforcement. The checked model and configuration are in `docs/models/HtmlAssets.tla` and `docs/models/HtmlAssets.cfg`. TLC explored 132 distinct states, 462 generated states, and depth 11 with no violations. Raw TLC evidence is retained locally. The prebuild command was `tlc -workers 1 -config HtmlAssets.cfg -metadir ../html-assets/tlc-states HtmlAssets.tla` from `.local/html-assets-preflight`; output is `.local/html-assets/prebuild-tlc.out`. Runtime tests are separate evidence.
