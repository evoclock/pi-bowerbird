(() => {
  const root = document.documentElement;
  root.dataset.lightFlatFill ??= "dots";
  const svg = document.querySelector("#viewport svg");
  const themeHooks = [];
  const drawer = document.getElementById("drawer");
  const dTitle = document.getElementById("drawer-title");
  const dBody = document.getElementById("drawer-body");
  const items = [...svg.querySelectorAll(".map-item")];
  let active = null;
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const key = "bowerbird:" + location.pathname;

  function setTheme(t) { root.dataset.theme = t; store.set(key + ":theme", t); document.getElementById("theme").textContent = t === "dark" ? "Light" : "Dark"; themeHooks.forEach((f) => f()); }
  function setLightFlatFill(fill) { root.dataset.lightFlatFill = fill; document.getElementById("light-flat-fill")?.setAttribute("aria-pressed", String(fill === "filled")); store.set(key + ":light-flat-fill", fill); themeHooks.forEach((f) => f()); }
  function setMotion(on) { root.classList.toggle("motion", on); document.getElementById("motion").setAttribute("aria-pressed", String(on)); store.set(key + ":motion", on ? "1" : "0"); }
  setTheme(store.get(key + ":theme") || root.dataset.theme);
  if (document.getElementById("light-flat-fill")) setLightFlatFill(store.get(key + ":light-flat-fill") || root.dataset.lightFlatFill);
  setMotion((store.get(key + ":motion") ?? (root.classList.contains("motion") ? "1" : "0")) === "1" && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  document.getElementById("theme").onclick = () => setTheme(root.dataset.theme === "dark" ? "light" : "dark");
  document.getElementById("motion").onclick = () => setMotion(!root.classList.contains("motion"));
  if (document.getElementById("light-flat-fill")) document.getElementById("light-flat-fill").onclick = () => setLightFlatFill(root.dataset.lightFlatFill === "filled" ? "dots" : "filled");

  const trace = document.getElementById("trace");
  function applyTrace(v) {
    for (const el of items) {
      el.classList.remove("is-dimmed");
      if (v === "all") continue;
      const t = (el.dataset.traces || "").split(/\s+/);
      if (!t.includes(v)) el.classList.add("is-dimmed");
    }
  }
  if (trace) trace.onchange = () => applyTrace(trace.value);

  function close(focus = true) {
    if (drawer.hidden) return;
    drawer.hidden = true; dBody.replaceChildren();
    if (active) { active.classList.remove("is-selected"); active.setAttribute("aria-expanded", "false"); if (focus) active.focus({ preventScroll: true }); }
    active = null;
  }
  function open(node) {
    if (active === node && !drawer.hidden) return close();
    const card = document.getElementById("detail-" + node.dataset.id);
    if (!card) return;
    if (active) { active.classList.remove("is-selected"); active.setAttribute("aria-expanded", "false"); }
    active = node; node.classList.add("is-selected"); node.setAttribute("aria-expanded", "true");
    dTitle.textContent = card.querySelector("summary .t").textContent;
    document.getElementById("drawer-kicker").textContent = card.dataset.kicker || "Component";
    dBody.innerHTML = card.querySelector(".detail").innerHTML;
    const b = node.getBoundingClientRect();
    drawer.classList.toggle("from-left", b.left + b.width / 2 > innerWidth / 2);
    drawer.hidden = false;
    document.getElementById("drawer-close").focus({ preventScroll: true });
  }
  for (const node of svg.querySelectorAll(".bb-node[data-id]")) {
    node.setAttribute("aria-controls", "drawer"); node.setAttribute("aria-expanded", "false");
    node.addEventListener("click", () => open(node));
    node.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(node); } });
  }
  document.getElementById("drawer-close").onclick = () => close();
  document.addEventListener("click", (e) => {
    if (!drawer.hidden && !drawer.contains(e.target) && !e.target.closest(".bb-node[data-id]")) close(false);
  });
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input,select,textarea")) return;
    if (e.key === "Escape") close();
    if (e.key === "t" || e.key === "T") document.getElementById("theme").click();
    if (e.key === "m" || e.key === "M") document.getElementById("motion").click();
  });

  const base = document.body.dataset.basename;
  function imageUrl() {
    const variant = root.dataset.theme === "light" && root.dataset.lightFlatFill === "filled" ? "light-filled" : root.dataset.theme;
    return new URL(encodeURIComponent(base) + ".minimap." + variant + ".svg", document.baseURI).href;
  }
  function save(blob, ext) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = base + "." + root.dataset.theme + "." + ext; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  function raster(type, ext) {
    const img = new Image();
    const vb = svg.viewBox.baseVal;
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = vb.width * 2; c.height = vb.height * 2;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => b && save(b, ext), type, 0.92);
    };
    img.src = imageUrl();
  }
  document.getElementById("export").onchange = (e) => {
    const v = e.target.value; e.target.value = "";
    if (v === "svg") {
      const a = document.createElement("a"); a.href = imageUrl(); a.download = base + "." + root.dataset.theme + ".svg"; a.click();
    }
    if (v === "png") raster("image/png", "png");
    if (v === "webp") raster("image/webp", "webp");
  };

  // ---- Navigation: zoom, pan, fit, fullscreen, minimap ---------------------
  // The SVG keeps its natural size inside a transformed viewport, so text stays
  // crisp at any zoom and node positions map 1:1 to diagram coordinates.
  const stage = document.getElementById("stage");
  const vp = document.getElementById("viewport");
  const level = document.getElementById("zoom-level");
  const vb = svg.viewBox.baseVal;
  const W = vb.width, H = vb.height;
  svg.setAttribute("width", W); svg.setAttribute("height", H);
  const MIN = 0.08, MAX = 4;
  let k = 1, tx = 0, ty = 0, atFit = true;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const box = () => stage.getBoundingClientRect();
  const fitScale = () => { const r = box(); return Math.min((r.width - 40) / W, (r.height - 40) / H); };

  function apply() {
    vp.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + k + ")";
    level.textContent = Math.round(k * 100) + "%";
    stage.classList.toggle("at-fit", atFit);
    drawMiniFrame();
  }
  function fit() {
    const r = box();
    k = clamp(fitScale(), MIN, MAX);
    tx = (r.width - W * k) / 2; ty = (r.height - H * k) / 2;
    atFit = true; apply();
  }
  function zoomAt(factor, cx, cy) {
    const nk = clamp(k * factor, MIN, MAX);
    tx = cx - (cx - tx) * (nk / k); ty = cy - (cy - ty) * (nk / k);
    k = nk; atFit = false; apply();
  }
  const zoomCenter = (f) => { const r = box(); zoomAt(f, r.width / 2, r.height / 2); };
  function actual() { const r = box(); zoomAt(1 / k, r.width / 2, r.height / 2); }
  function panBy(dx, dy) { tx += dx; ty += dy; atFit = false; apply(); }

  document.getElementById("zoom-in").onclick = () => zoomCenter(1.25);
  document.getElementById("zoom-out").onclick = () => zoomCenter(0.8);
  document.getElementById("zoom-fit").onclick = fit;
  level.onclick = actual;
  document.getElementById("fullscreen").onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (stage.requestFullscreen) stage.requestFullscreen();
  };
  document.addEventListener("fullscreenchange", () => requestAnimationFrame(fit));

  // Ctrl/Cmd + wheel (and trackpad pinch, which reports ctrlKey) zooms at the
  // cursor. A plain wheel pans only once zoomed in, so the page still scrolls.
  stage.addEventListener("wheel", (e) => {
    const r = box();
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0022), e.clientX - r.left, e.clientY - r.top); }
    else if (!atFit) { e.preventDefault(); panBy(-e.deltaX, -e.deltaY); }
  }, { passive: false });

  // Drag to pan anywhere; two pointers pinch-zoom. A drag never opens a node.
  const pointers = new Map();
  let moved = 0, pinch = null;
  stage.addEventListener("pointerdown", (e) => {
    // Every press starts fresh: a finished drag must never swallow the next
    // click (that broke the zoom buttons after panning).
    moved = 0;
    if (e.target.closest(".nav,.minimap")) return;
    // A new primary pointer means any earlier gesture is over; stale entries
    // would otherwise turn the next drag into a phantom pinch.
    if (e.isPrimary) { pointers.clear(); pinch = null; }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
    }
  });
  stage.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), r = box();
      zoomAt(d / pinch.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      pinch.d = d; moved += 10; return;
    }
    moved += Math.abs(dx) + Math.abs(dy);
    // Capture only once this is really a drag: capturing on pointerdown would
    // retarget the click away from the node and break the detail drawer.
    if (moved > 4) {
      if (!stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId);
      stage.classList.add("panning"); panBy(dx, dy);
    }
  });
  const release = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; if (!pointers.size) stage.classList.remove("panning"); };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("click", (e) => {
    if (moved > 4 && !e.target.closest(".nav,.minimap")) { e.stopPropagation(); e.preventDefault(); }
    moved = 0;
  }, true);

  // The stage must never scroll: focusing a node would scroll it to "reveal"
  // the node and shift every coordinate the transform relies on. CSS uses
  // overflow:clip; this guard covers browsers without it.
  stage.addEventListener("scroll", () => { stage.scrollLeft = 0; stage.scrollTop = 0; });
  // Keyboard focus on an off-screen node pans the view to it instead.
  stage.addEventListener("focusin", (e) => {
    const node = e.target.closest && e.target.closest(".bb-node");
    if (!node) return;
    const r = box(), b = node.getBoundingClientRect(), m = 40;
    let dx = 0, dy = 0;
    if (b.left < r.left + m) dx = r.left + m - b.left; else if (b.right > r.right - m) dx = r.right - m - b.right;
    if (b.top < r.top + m) dy = r.top + m - b.top; else if (b.bottom > r.bottom - m) dy = r.bottom - m - b.bottom;
    if (dx || dy) panBy(dx, dy);
  });
  stage.addEventListener("dblclick", (e) => {
    if (e.target.closest(".bb-node,.nav,.minimap")) return;
    const r = box(); zoomAt(e.shiftKey ? 0.6 : 1.6, e.clientX - r.left, e.clientY - r.top);
  });

  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input,select,textarea")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") zoomCenter(1.25);
    else if (e.key === "-" || e.key === "_") zoomCenter(0.8);
    else if (e.key === "0" || e.key === "f" || e.key === "F") fit();
    else if (e.key === "1") actual();
    else if (document.activeElement === stage && e.key.startsWith("Arrow")) {
      e.preventDefault();
      const s = e.shiftKey ? 200 : 60;
      panBy(e.key === "ArrowLeft" ? s : e.key === "ArrowRight" ? -s : 0, e.key === "ArrowUp" ? s : e.key === "ArrowDown" ? -s : 0);
    }
  });

  // Minimap: the standalone render as an image, with the current view framed.
  const mini = document.getElementById("minimap");
  const miniImg = document.getElementById("minimap-img");
  const frame = document.getElementById("minimap-frame");
  function paintMini() { miniImg.src = imageUrl(); }
  function drawMiniFrame() {
    const r = box(), m = mini.clientWidth / W;
    frame.style.left = (-tx / k) * m + "px"; frame.style.top = (-ty / k) * m + "px";
    frame.style.width = (r.width / k) * m + "px"; frame.style.height = (r.height / k) * m + "px";
  }
  function jump(e) {
    const mr = mini.getBoundingClientRect(), m = mini.clientWidth / W, r = box();
    const px = (e.clientX - mr.left) / m, py = (e.clientY - mr.top) / m;
    tx = r.width / 2 - px * k; ty = r.height / 2 - py * k; atFit = false; apply();
  }
  let miniDrag = false;
  mini.addEventListener("pointerdown", (e) => { miniDrag = true; mini.setPointerCapture(e.pointerId); jump(e); });
  mini.addEventListener("pointermove", (e) => { if (miniDrag) jump(e); });
  mini.addEventListener("pointerup", () => { miniDrag = false; });
  themeHooks.push(paintMini);
  paintMini();

  new ResizeObserver(() => { if (atFit) fit(); else drawMiniFrame(); }).observe(stage);
  fit();
})();