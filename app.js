"use strict";
const view = document.getElementById("view");
const REGIONS = { US: "US", CA: "Canada", GB: "UK" };
const TRENDS = { Rising: "▲ Rising", Peaking: "◆ Peaking", Cooling: "▼ Cooling", New: "+ New" };
let data = null, region = null, category = null, loadedAt = 0;

/* ---------- small helpers ---------- */
function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in node) node[k] = v; else node.setAttribute(k, v);
  }
  node.append(...kids.filter(k => k !== null && k !== undefined));
  return node;
}
function svg(tag, attrs, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const short = n => n === null || n === undefined ? "hidden" : compact.format(n);
const signed = n => (n < 0 ? "−" : "+") + compact.format(Math.abs(n));
const day = (iso, opts) => new Date(iso + "T12:00:00").toLocaleDateString("en", opts);
const link = (id, v) => "https://www.youtube.com/" + (v.short ? "shorts/" : "watch?v=") + id;

/* mq is small and always there. sd and maxres are sharper but can be missing, so they fall back. */
function thumb(id, size = "mqdefault", eager) {
  const img = el("img", { alt: "", decoding: "async", loading: eager ? "eager" : "lazy", className: size === "sddefault" ? "sd" : "" });
  const small = () => { img.onerror = img.onload = null; img.className = ""; img.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`; };
  img.onerror = small;
  img.onload = () => { if (img.naturalWidth <= 120) small(); };
  img.src = `https://i.ytimg.com/vi/${id}/${size}.jpg`;
  return img;
}

/* Radar colors: teal under 1K views an hour, yellow to 30K, orange to 300K, coral above. */
const level = rate => rate >= 3e5 ? 4 : rate >= 3e4 ? 3 : rate >= 1e3 ? 2 : 1;
const speed = (rate, unit = "/hour") => el("span", { className: `speed l${level(rate)}` }, short(rate) + unit);
const open = (id, v) => ({ href: link(id, v), target: "_blank", rel: "noopener" });

/* ---------- pieces ---------- */
function shot(id, { rank, kind, tall, cls = "", sharp } = {}) {
  const v = data.videos[id];
  if (!v) return null;
  tall ??= v.short;
  const nums = el("div", { className: "nums" }, el("span", {}, el("strong", {}, short(v.views)), " views"));
  if (v.g24) nums.append(el("span", {}, el("strong", {}, signed(v.g24[0])), ` in ${Math.round(v.g24[1])} hours`));
  if (v.g7) nums.append(el("span", {}, el("strong", {}, signed(v.g7[0])), ` in ${Math.round(v.g7[1] / 24)} days`));
  return el("a", { className: `shot ${tall ? "tall" : "wide"} ${cls}`, ...open(id, v) },
    thumb(id, sharp ? "maxresdefault" : tall && v.short ? "sddefault" : tall ? "mqdefault" : "maxresdefault", sharp),
    rank ? el("span", { className: "rank" }, String(rank)) : null,
    el("div", { className: "in" }, kind ? el("span", { className: "kind" }, kind) : null,
      v.rate !== undefined ? speed(v.rate) : null,
      el("b", { className: "clamp" }, v.title), el("span", { className: "by" }, v.channel), nums));
}
const gallery = ids => ids.length ? el("div", { className: "gallery" }, ...ids.map((id, i) => shot(id, { rank: i + 1 })).filter(Boolean))
  : el("p", { className: "note" }, "No videos here today.");

/* The seven fastest videos. Rank 1 sits in the middle, the rest move outward as they slow down. */
function radar(ids) {
  const spots = [[50, 50, 32], [24.0, 35.0, 21], [77.3, 34.2, 20], [50.0, 83.5, 18], [50.0, 14.0, 17], [83.3, 69.2, 16], [14.5, 70.5, 15]];
  return el("div", { className: "radar", role: "group", ariaLabel: "The seven fastest videos, fastest in the middle" },
    ...ids.slice(0, spots.length).map((id, i) => {
      const v = data.videos[id], [x, y, s] = spots[i];
      const a = el("a", { className: "blip", ...open(id, v), ariaLabel: `${v.title}, ${short(v.rate)} views an hour` },
        thumb(id, i ? "mqdefault" : "maxresdefault", true), speed(v.rate, ""));
      for (const [k, val] of Object.entries({ "--x": x + "%", "--y": y + "%", "--s": s + "%", "--d": i * 90 + "ms", "--c": `var(--h${level(v.rate)})` })) a.style.setProperty(k, val);
      return a;
    }));
}

function chart(f) {
  const W = 320, H = 120, L = 6, R = 48, T = 12, B = 22, pts = f.history;
  const fig = el("figure", {});
  if (pts.length < 2) return el("p", { className: "note" }, "The daily chart starts with the second day of readings.");
  const max = Math.max(...pts.map(p => p.vph), 1);
  const t0 = Date.parse(pts[0].day), span = Math.max(Date.parse(pts.at(-1).day) - t0, 1);
  const x = p => L + (W - L - R) * (Date.parse(p.day) - t0) / span;
  const y = p => T + (H - T - B) * (1 - p.vph / max);
  const label = p => `${day(p.day, { month: "short", day: "numeric" })}: ${short(p.vph)} views an hour`;
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", tabindex: "0",
    "aria-label": `${f.name}, views per hour by day. ${pts.map(label).join("; ")}` });
  s.append(svg("line", { class: "axis", x1: L, x2: W - R, y1: H - B, y2: H - B }));
  const line = "M" + pts.map(p => `${x(p).toFixed(1)} ${y(p).toFixed(1)}`).join("L");
  s.append(svg("path", { class: "area", d: `${line}L${W - R} ${H - B}L${L} ${H - B}Z` }), svg("path", { class: "series", d: line }));
  const last = pts.at(-1), dot = svg("circle", { class: "dot", r: 5, cx: x(last), cy: y(last) });
  s.append(dot, svg("text", { class: "tick", x: x(last) + 10, y: y(last) + 4 }, short(last.vph)),
    svg("text", { class: "tick", x: L, y: H - 6 }, day(pts[0].day, { month: "short", day: "numeric" })));
  s.append(svg("text", { class: "tick", x: W - R, y: H - 6, "text-anchor": "end" }, day(last.day, { month: "short", day: "numeric" })));
  const cap = el("figcaption", {}, "Slide along the line to see each day.");
  let at = pts.length - 1;
  const show = i => { at = i; dot.setAttribute("cx", x(pts[i])); dot.setAttribute("cy", y(pts[i])); cap.textContent = label(pts[i]); };
  const near = e => {
    const box = s.getBoundingClientRect(), px = (e.clientX - box.left) * W / box.width;
    show(pts.reduce((best, p, i) => Math.abs(x(p) - px) < Math.abs(x(pts[best]) - px) ? i : best, 0));
  };
  s.addEventListener("pointerdown", near);
  s.addEventListener("pointermove", near);
  s.addEventListener("keydown", e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); show(Math.max(0, Math.min(pts.length - 1, at + step))); }
  });
  fig.append(s, cap);
  return fig;
}

/* Logo: radar rings swept by a climbing trend line. The icons in /icons use the same shape. */
function logo() {
  const mark = svg("svg", { viewBox: "0 0 48 48", "aria-hidden": "true" });
  mark.append(svg("rect", { class: "tilebg", width: 48, height: 48, rx: 12 }));
  for (const r of [11, 20, 29]) mark.append(svg("path", { class: "ring", d: `M10 ${38 - r}A${r} ${r} 0 0 1 ${10 + r} 38` }));
  mark.append(svg("path", { class: "climb", d: "M10 38 19 27 26 32 38 14M28.5 13.5 38 14 38.5 23.5" }), svg("circle", { class: "peak", cx: 15.5, cy: 13.5, r: 4 }));
  return el("h1", { className: "logo" }, mark, el("span", {}, "Trend", el("br"), "Radar"));
}

/* ---------- screens ---------- */
function home() {
  const h = data.home, f = data.formats.find(x => x.name === h.format);
  const updated = new Date(data.updated), old = Date.now() - updated > 30 * 36e5;
  const when = updated.toLocaleString("en", { weekday: "long", hour: "numeric", minute: "2-digit" });
  return [
    el("div", { className: "top" }, logo(), el("p", { className: "today" },
      el("strong", {}, new Date().toLocaleDateString("en", { weekday: "long" })), new Date().toLocaleDateString("en", { month: "long", day: "numeric" }))),
    el("p", { className: "note" }, `Updated ${when}.` + (old ? " The daily update is late. Check that the PC is on and signed in." : "")),
    radar(data.breakout.ids),
    el("p", { className: "note" }, "Closer to the middle is faster. Tap one to watch."),
    el("div", { className: "home" },
      shot(h.breakout, { kind: "Fastest breakout", cls: "lead", tall: false, sharp: true }),
      shot(h.story, { kind: "Top story Short", cls: "story", tall: true }),
      f ? el("a", { className: "block", href: "#formats" }, el("span", { className: "kind" }, "Fastest AI format"), el("b", {}, f.name),
        el("span", { className: "big" }, short(f.vph)), el("small", {}, "views an hour, typical new upload")) : null,
      shot(h.clip, { kind: "Top clip candidate", tall: false }))];
}

function breakout() {
  const b = data.breakout;
  const names = { topics: "Topics", words: "Title words", formats: "Formats", sounds: "Songs credited" };
  const shared = Object.entries(names).filter(([k]) => b[k].length).flatMap(([k, name]) => [el("h3", {}, name),
    el("div", { className: "tags" }, ...b[k].map(([w, n]) => el("span", {}, w, el("em", {}, String(n)))))]);
  return [el("h1", {}, "Breakout trends"),
    el("p", { className: "note" }, `The ${b.ids.length} fastest of ${b.tracked.toLocaleString("en")} videos on the popular charts.`),
    gallery(b.ids), shared.length ? el("h2", {}, "What they share") : null, ...shared];
}

function formats() {
  const p = data.phrases;
  const top = Math.max(...data.formats.map(f => f.vph || 0), 1);
  const sections = data.formats.map(f => el("section", { className: "format" },
    el("header", {}, el("h2", {}, f.name), el("span", { className: `trend ${f.label}` }, TRENDS[f.label])),
    el("div", { className: "big" }, f.vph === null ? "No reading" : short(f.vph), f.vph === null ? null : el("small", {}, " views an hour")),
    el("p", { className: "note" }, `${f.uploads} uploads found this week, ${f.shorts} Shorts. Speed from ${f.measured} videos.`
      + (f.auto ? " Added automatically." : "")),
    chart(f), el("div", { className: "rail" }, ...f.ids.map(id => shot(id, { tall: true })).filter(Boolean))));
  const board = el("ol", { className: "board" }, ...data.formats.map((f, i) => {
    const bar = el("i", { className: `l${level(f.vph || 0)}` });
    bar.style.setProperty("--w", 100 * (f.vph || 0) / top + "%");
    return el("li", {}, el("button", { type: "button", onclick: () => sections[i].scrollIntoView({ behavior: calm() ? "auto" : "smooth" }) },
      el("span", {}, f.name), el("strong", {}, f.vph === null ? "none" : short(f.vph)), bar));
  }));
  return [el("h1", {}, "AI format radar"),
    el("p", { className: "note" }, "Typical views per hour in a video's first 48 hours."), board,
    data.early.length ? el("p", { className: "signal" }, el("strong", {}, "Early signal: " + data.early.join(", ")), "Few uploads, but they're moving fast.") : null,
    ...sections, el("h2", {}, "New and rising phrases"),
    p.items.length ? el("div", { className: "tags" }, ...p.items.map(([w, kind, n]) => el("span", {}, w, el("em", {}, `${kind === "new" ? "new" : "rising"}, ${n} videos`))))
      : el("p", { className: "note" }, p.ready ? "None this week." : "These start after about two weeks of daily runs.")];
}

function lists() {
  return [el("h1", {}, "My lists"), ...data.lists.flatMap(x => x.groups.flatMap(g => [
    el("h2", {}, x.title + (x.groups.length > 1 ? (g.format === "short" ? ", Shorts" : ", over 60 seconds") : "")), gallery(g.ids)]))];
}

function chooser(label, options, current, pick, big) {
  return el("div", { className: "pick" + (big ? " big" : ""), role: "group", ariaLabel: label }, ...options.map(([value, text]) =>
    el("button", { type: "button", ariaPressed: String(value === current), onclick: () => pick(value) }, text)));
}
function popular() {
  const regions = data.popular.filter(r => r.categories.length);
  if (!regions.length) return [el("h1", {}, "Popular"), el("p", { className: "note" }, "No charts today.")];
  const r = regions.find(x => x.region === region) || regions[0];
  const c = r.categories.find(x => x.name === category) || r.categories[0];
  const redraw = side => { const old = side && view.querySelectorAll(".pick")[1]?.scrollLeft; draw(); if (old) view.querySelectorAll(".pick")[1].scrollLeft = old; };
  return [el("h1", {}, "Popular"),
    chooser("Country", regions.map(x => [x.region, REGIONS[x.region] || x.region]), r.region, v => { region = v; redraw(true); }, true),
    chooser("Category", r.categories.map(x => [x.name, x.name]), c.name, v => { category = v; redraw(true); }),
    gallery(c.ids)];
}

/* ---------- drawing and loading ---------- */
const SCREENS = { home, breakout, formats, lists, popular };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const current = () => SCREENS[location.hash.slice(1)] ? location.hash.slice(1) : "home";
function draw() {
  const name = current();
  for (const a of document.querySelectorAll("nav a")) {
    if (a.hash === "#" + name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  if (!data) return;
  view.replaceChildren(...SCREENS[name]().filter(Boolean),
    el("footer", {}, "Data from YouTube", el("br"),
      el("a", { href: "https://www.youtube.com/t/terms", target: "_blank", rel: "noopener" }, "YouTube Terms of Service")));
}
async function load() {
  loadedAt = Date.now();
  try {
    const r = await fetch("data.json", { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    const fresh = await r.json();
    if (!data || fresh.updated !== data.updated) { data = fresh; draw(); }
  } catch {
    if (!data) view.replaceChildren(el("p", { className: "empty" }, "The numbers couldn't load. Check your connection, then reopen the app."));
  }
}
addEventListener("hashchange", () => {
  const go = () => { draw(); scrollTo(0, 0); view.focus({ preventScroll: true }); };
  if (document.startViewTransition && !calm() && !document.hidden) document.startViewTransition(go); else go();
});
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - loadedAt > 60e3) load(); });
draw();
load();
if ("serviceWorker" in navigator) {
  /* When a new version of the app arrives, switch to it at once. */
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
