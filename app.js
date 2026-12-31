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
const thumb = (id, eager) => el("img", { src: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, alt: "", width: 320, height: 180,
  loading: eager ? "eager" : "lazy", decoding: "async" });

/* Speed scale, 10 steps, each about 3x the one before: 100 views an hour to 1 million and up. */
function echo(rate) {
  const on = Math.max(1, Math.min(10, Math.round(Math.log10(Math.max(rate, 1)) * 2 - 2)));
  const bar = el("div", { className: "echo", ariaHidden: "true" });
  for (let i = 0; i < 10; i++) bar.append(el("i", { className: i < on ? "on" : "" }));
  return bar;
}

/* ---------- pieces ---------- */
function card(id) {
  const v = data.videos[id];
  if (!v) return null;
  const nums = el("div", { className: "nums" }, el("span", {}, el("strong", {}, short(v.views)), " views"));
  if (v.rate !== undefined) nums.append(el("span", {}, el("strong", {}, short(v.rate)), " an hour"));
  if (v.g24) nums.append(el("span", {}, el("strong", {}, signed(v.g24[0])), ` in ${Math.round(v.g24[1])} hours`));
  if (v.g7) nums.append(el("span", {}, el("strong", {}, signed(v.g7[0])), ` in ${Math.round(v.g7[1] / 24)} days`));
  return el("a", { className: "card" + (v.short ? " short" : ""), href: link(id, v), target: "_blank", rel: "noopener" },
    thumb(id), el("div", {}, el("b", { className: "clamp" }, v.title), el("div", { className: "by" }, v.channel),
      v.rate !== undefined ? echo(v.rate) : null, nums));
}
const cards = ids => ids.length ? el("div", { className: "cards" }, ...ids.map(card))
  : el("p", { className: "note" }, "No videos here today.");

function videoTile(id, kind, wide) {
  const v = data.videos[id];
  if (!v) return null;
  const fast = v.rate !== undefined;
  return el("a", { className: "tile" + (wide ? " wide" : ""), href: link(id, v), target: "_blank", rel: "noopener" },
    thumb(id, true), el("div", { className: "in" }, el("span", { className: "kind" }, kind),
      el("span", { className: "name clamp" }, v.title),
      el("span", { className: "big" }, wide && fast ? short(v.rate) + " an hour" : short(v.views) + " views"),
      wide && fast ? echo(v.rate) : null,
      wide && fast ? el("span", { className: "note" }, short(v.views) + " views so far") : null));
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
  s.append(svg("path", { class: "series", d: "M" + pts.map(p => `${x(p).toFixed(1)} ${y(p).toFixed(1)}`).join("L") }));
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

/* ---------- screens ---------- */
function home() {
  const h = data.home, f = data.formats.find(x => x.name === h.format);
  const updated = new Date(data.updated), old = Date.now() - updated > 30 * 36e5;
  const when = updated.toLocaleString("en", { weekday: "long", hour: "numeric", minute: "2-digit" });
  return [
    el("h1", {}, new Date().toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })),
    el("p", { className: "note" }, `Updated ${when}.` + (old ? " The daily update is late. Check that the PC is on and signed in." : "")),
    el("div", { className: "tiles" },
      videoTile(h.breakout, "Fastest breakout", true),
      f ? el("a", { className: "tile wide", href: "#formats" }, el("div", { className: "in" },
        el("span", { className: "kind" }, "Fastest AI format"), el("span", { className: "name" }, f.name),
        el("span", { className: "big" }, short(f.vph) + " an hour"), echo(f.vph),
        el("span", { className: "note" }, `Typical speed of a new upload. Trend: ${f.label.toLowerCase()}`))) : null,
      videoTile(h.clip, "Top clip candidate"), videoTile(h.story, "Top story Short"))];
}

function breakout() {
  const b = data.breakout;
  const names = { topics: "Topics", words: "Title words", formats: "Formats", sounds: "Songs credited" };
  const shared = Object.entries(names).filter(([k]) => b[k].length)
    .map(([k, name]) => el("div", {}, el("dt", {}, name), el("dd", {}, b[k].map(([w, n]) => `${w} (${n})`).join(", "))));
  return [el("h1", {}, "Breakout trends"),
    el("p", { className: "note" }, `The ${b.ids.length} fastest of ${b.tracked.toLocaleString("en")} videos on the popular charts.`),
    cards(b.ids), shared.length ? el("h2", {}, "What they share") : null, shared.length ? el("dl", {}, ...shared) : null];
}

function formats() {
  const p = data.phrases;
  return [el("h1", {}, "AI format radar"),
    el("p", { className: "note" }, "Typical views per hour in a video's first 48 hours."),
    data.early.length ? el("p", {}, el("strong", {}, "Early signal: "), data.early.join(", ") + ". Few uploads, high speed.") : null,
    ...data.formats.map(f => el("section", { className: "format" },
      el("header", {}, el("h2", {}, f.name), el("span", { className: "trend" }, TRENDS[f.label])),
      el("div", { className: "big" }, f.vph === null ? "No reading" : short(f.vph), f.vph === null ? null : el("small", {}, " views an hour")),
      el("p", { className: "note" }, `${f.uploads} uploads found this week, ${f.shorts} Shorts. Speed from ${f.measured} videos.`
        + (f.auto ? " Added automatically." : "")),
      chart(f), f.ids.length ? el("details", {}, el("summary", {}, "Fastest videos"), cards(f.ids)) : null)),
    el("h2", {}, "New and rising phrases"),
    p.items.length ? el("dl", {}, ...p.items.map(([w, kind, n]) => el("div", {}, el("dt", {}, w),
      el("dd", {}, `${kind === "new" ? "New this week" : "Up sharply"}, ${n} videos`))))
      : el("p", { className: "note" }, p.ready ? "None this week." : "These start after about two weeks of daily runs.")];
}

function lists() {
  return [el("h1", {}, "My lists"), ...data.lists.flatMap(x => x.groups.flatMap(g => [
    el("h2", {}, x.title + (x.groups.length > 1 ? (g.format === "short" ? ", Shorts" : ", over 60 seconds") : "")), cards(g.ids)]))];
}

function chooser(label, options, current, pick) {
  return el("div", { className: "pick", role: "group", ariaLabel: label }, ...options.map(([value, text]) =>
    el("button", { type: "button", ariaPressed: String(value === current), onclick: () => pick(value) }, text)));
}
function popular() {
  const regions = data.popular.filter(r => r.categories.length);
  if (!regions.length) return [el("h1", {}, "Popular"), el("p", { className: "note" }, "No charts today.")];
  const r = regions.find(x => x.region === region) || regions[0];
  const c = r.categories.find(x => x.name === category) || r.categories[0];
  const redraw = side => { const old = side && view.querySelectorAll(".pick")[1]?.scrollLeft; draw(); if (old) view.querySelectorAll(".pick")[1].scrollLeft = old; };
  return [el("h1", {}, "Popular"),
    chooser("Country", regions.map(x => [x.region, REGIONS[x.region] || x.region]), r.region, v => { region = v; redraw(true); }),
    chooser("Category", r.categories.map(x => [x.name, x.name]), c.name, v => { category = v; redraw(true); }),
    cards(c.ids)];
}

/* ---------- drawing and loading ---------- */
const SCREENS = { home, breakout, formats, lists, popular };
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
addEventListener("hashchange", () => { draw(); scrollTo(0, 0); view.focus({ preventScroll: true }); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - loadedAt > 60e3) load(); });
draw();
load();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
