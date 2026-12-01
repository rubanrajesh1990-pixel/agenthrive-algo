"use strict";
let ALL = [], RANGE = "today", DAY = null, TODAY = "", DATA = {};
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DOWS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = id => document.getElementById(id);
const f0 = n => Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const f2 = n => Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sgn = n => (n < 0 ? "-" : n > 0 ? "+" : "") + "₹" + f0(n);
const cls = n => (n < 0 ? "neg" : n > 0 ? "pos" : "");
const parse = d => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd); };
const iso = dt => dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
const short = d => { const x = parse(d); return x.getDate() + " " + MON[x.getMonth()]; };
const long = d => { const x = parse(d); return DOWS[x.getDay()] + ", " + x.getDate() + " " + MON[x.getMonth()] + " " + x.getFullYear(); };
function istNow() {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(new Date());
  const g = t => p.find(x => x.type === t).value;
  return { date: g("year") + "-" + g("month") + "-" + g("day"), mins: +g("hour") * 60 + +g("minute"), wd: g("weekday") };
}
function el(tag, attrs, text) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
}

/* NSE trading holidays (official circular). The server adds more through trades.json "holidays". */
let HOLIDAYS = { "2026-12-25": "Christmas" };

/* next trading day after `d` (skips weekends and holidays) */
function nextOpen(d) {
  const x = parse(d);
  for (let i = 0; i < 15; i++) {
    x.setDate(x.getDate() + 1);
    const k = iso(x), wd = x.getDay();
    if (wd !== 0 && wd !== 6 && !(k in HOLIDAYS)) return x;
  }
  return x;
}
function nextLabel(d) {
  const x = nextOpen(d), diff = Math.round((x - parse(d)) / 864e5);
  return (diff === 1 ? "tomorrow" : DOWS[x.getDay()] + " " + x.getDate() + " " + MON[x.getMonth()]) + " 9:15";
}

/* market status pill */
function market() {
  const n = istNow(), open = 9 * 60 + 15, close = 15 * 60 + 30;
  const hol = HOLIDAYS[n.date];
  const trading = !["Sat", "Sun"].includes(n.wd) && !hol;
  const pill = $("mkt"), t = $("mktText");
  const hm = m => (m >= 60 ? Math.floor(m / 60) + "h " : "") + (m % 60) + "m";
  pill.className = "pill";
  if (trading && n.mins >= open && n.mins < close) { pill.className = "pill live"; t.textContent = "LIVE · market open"; }
  else if (trading && n.mins < open) t.textContent = "Market opens in " + hm(open - n.mins);
  else if (hol) t.textContent = "Market holiday · " + hol + " · opens " + nextLabel(n.date);
  else t.textContent = "Market closed · opens " + nextLabel(n.date);
  if (n.date !== TODAY) { TODAY = n.date; $("todayDate").textContent = long(TODAY); }
}

/* data helpers */
function inRange(t) {
  if (RANGE === "all") return true;
  if (RANGE === "today") return t.d === TODAY;
  if (RANGE === "month") return t.d.slice(0, 7) === TODAY.slice(0, 7);
  const now = parse(TODAY), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return t.d >= iso(mon) && t.d <= TODAY;
}
function stats(tr) {
  const w = tr.filter(t => t.p > 0), l = tr.filter(t => t.p < 0), sum = a => a.reduce((s, t) => s + t.p, 0);
  let run = 0, peak = 0, dd = 0, streak = 0, best = 0;
  tr.forEach(t => { run += t.p; peak = Math.max(peak, run); dd = Math.max(dd, peak - run); streak = t.p > 0 ? streak + 1 : 0; best = Math.max(best, streak); });
  const byDay = {}; tr.forEach(t => { byDay[t.d] = (byDay[t.d] || 0) + t.p; });
  return { tot: sum(tr), n: tr.length, w: w.length, l: l.length, wr: tr.length ? w.length / tr.length * 100 : null,
    pf: l.length ? sum(w) / -sum(l) : (w.length ? Infinity : null), aw: w.length ? sum(w) / w.length : 0, al: l.length ? sum(l) / l.length : 0,
    dd, streak: best, byDay, bestTrade: tr.reduce((b, t) => (!b || t.p > b.p ? t : b), null) };
}

/* count-up */
function countTo(node, val, fmt) {
  if (RM) { node.textContent = fmt(val); return; }
  const t0 = performance.now(), dur = 900;
  (function step(t) {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    node.textContent = fmt(val * e);
    if (k < 1) requestAnimationFrame(step); else node.textContent = fmt(val);
  })(t0);
}

const LABEL = { today: "Today's P&L", week: "This week's P&L", month: "This month's P&L", all: "Total P&L since 1 Dec" };

function renderHero(S) {
  $("heroLabel").textContent = LABEL[RANGE];
  const h = $("heroPnl"); h.className = "hero-num " + cls(S.tot);
  countTo(h, S.tot, v => (S.tot < 0 ? "-" : S.tot > 0 ? "+" : "") + "₹" + f0(v));
  $("heroSub").textContent = S.n ? S.n + (S.n === 1 ? " trade · " : " trades · ") + S.w + " won · " + S.l + " lost"
    : (RANGE === "today" ? "No trades yet today." : "No trades in this period yet.");
  const pct = S.wr == null ? 0 : S.wr;
  $("ringNum").textContent = S.wr == null ? "-" : Math.round(pct) + "%";
  const fg = $("ringFg"); fg.style.strokeDashoffset = 314.16;
  requestAnimationFrame(() => requestAnimationFrame(() => { fg.style.strokeDashoffset = 314.16 * (1 - pct / 100); }));
}
function renderKpis(S) {
  const items = [["Trades", String(S.n), ""],
    ["Profit factor", S.pf == null ? "-" : S.pf === Infinity ? "∞" : S.pf.toFixed(2), ""],
    ["Avg win / loss", S.n ? "₹" + f0(S.aw) + " / ₹" + f0(S.al) : "-", ""],
    ["Max drawdown", S.dd ? "-₹" + f0(S.dd) : "₹0", S.dd ? "neg" : ""]];
  const r = $("kpis"); r.textContent = "";
  items.forEach(([l, v, c]) => { const k = el("div", { class: "kpi" }); k.appendChild(el("div", { class: "label" }, l)); k.appendChild(el("div", { class: "v " + c }, v)); r.appendChild(k); });
}
function renderHl(S, tr) {
  const days = Object.entries(S.byDay).sort((a, b) => b[1] - a[1]);
  const bt = S.bestTrade && S.bestTrade.p > 0 ? S.bestTrade : null;
  const bd = days.length && days[0][1] > 0 ? days[0] : null;
  const items = [
    ["🏆", "Best trade", bt ? sgn(bt.p) : "-", bt ? bt.s + " · " + short(bt.d) : "Waiting for a winner", bt ? "pos" : ""],
    ["🔥", "Best win streak", S.streak ? S.streak + (S.streak === 1 ? " win" : " wins") + " in a row" : "-", S.streak > 1 ? "On fire" : "Builds with each target", ""],
    ["📅", "Best day", bd ? sgn(bd[1]) : "-", bd ? long(bd[0]) : "Waiting for a profit day", bd ? "pos" : ""]];
  const r = $("hl"); r.textContent = "";
  items.forEach(([ic, l, v, s, c]) => {
    const k = el("div", { class: "hlc" }); k.appendChild(el("div", { class: "ic", "aria-hidden": "true" }, ic));
    const b = el("div"); b.appendChild(el("div", { class: "label" }, l)); b.appendChild(el("div", { class: "v " + c }, v)); b.appendChild(el("div", { class: "s" }, s));
    k.appendChild(b); r.appendChild(k);
  });
}

function niceStep(range, ticks) { const raw = range / ticks, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag; }
function renderChart(tr, animate) {
  const host = $("chart"); host.textContent = "";
  $("chartRange").textContent = tr.length ? short(tr[0].d) + (tr[0].d !== tr[tr.length - 1].d ? " – " + short(tr[tr.length - 1].d) : "") : "";
  if (!tr.length) { host.style.height = "auto"; const e = el("div", { class: "empty" }); e.appendChild(el("span", { class: "big" }, "📈")); e.appendChild(document.createTextNode("The curve starts with the first trade.")); host.appendChild(e); return; }
  host.style.height = "";
  const W = host.clientWidth || 600, H = 230, ml = 50, mr = 12, mt = 12, mb = 22;
  const pts = [0]; tr.forEach(t => pts.push(pts[pts.length - 1] + t.p));
  const lo = Math.min(0, ...pts), hi = Math.max(0, ...pts), step = niceStep((hi - lo) || 1, 4);
  const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
  const x = i => ml + (W - ml - mr) * (pts.length > 1 ? i / (pts.length - 1) : 0.5);
  const y = v => mt + (H - mt - mb) * (1 - (v - y0) / ((y1 - y0) || 1));
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", W); svg.setAttribute("height", H); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Cumulative profit and loss by trade");
  const add = (tag, a) => { const n = document.createElementNS(NS, tag); for (const k in a) n.setAttribute(k, a[k]); svg.appendChild(n); return n; };
  const defs = add("defs", {});
  const lg = document.createElementNS(NS, "linearGradient"); lg.setAttribute("id", "area"); lg.setAttribute("x1", 0); lg.setAttribute("x2", 0); lg.setAttribute("y1", 0); lg.setAttribute("y2", 1);
  [["0", "#d4a85a", ".35"], ["1", "#d4a85a", "0"]].forEach(([o, c, op]) => { const s = document.createElementNS(NS, "stop"); s.setAttribute("offset", o); s.setAttribute("stop-color", c); s.setAttribute("stop-opacity", op); lg.appendChild(s); });
  defs.appendChild(lg);
  for (let v = y0; v <= y1 + 1e-9; v += step) {
    add("line", { x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: v === 0 ? "rgba(255,255,255,.22)" : "rgba(255,255,255,.07)", "stroke-dasharray": v === 0 ? "" : "3 4" });
    const t = add("text", { x: ml - 8, y: y(v) + 4, "text-anchor": "end", fill: "#a8a59c", "font-size": 11, "font-family": "IBM Plex Mono, monospace" });
    t.textContent = (v < 0 ? "-" : "") + f0(v);
  }
  const line = pts.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" ");
  add("path", { d: line + " L" + x(pts.length - 1).toFixed(1) + " " + y(y0 > 0 ? y0 : 0).toFixed(1) + " L" + x(0).toFixed(1) + " " + y(y0 > 0 ? y0 : 0).toFixed(1) + " Z", fill: "url(#area)", class: animate ? "fade" : "" });
  const p = add("path", { d: line, fill: "none", stroke: "#e8c98a", "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" });
  if (animate && !RM) { const L = p.getTotalLength(); p.style.setProperty("--len", L); p.setAttribute("class", "draw"); }
  pts.forEach((v, i) => { if (i) add("circle", { cx: x(i), cy: y(v), r: 3, fill: tr[i - 1].p >= 0 ? "#3ccf91" : "#ff6b63", class: animate ? "fade" : "" }); });
  const mark = add("circle", { r: 6, fill: "#0c0c10", stroke: "#e8c98a", "stroke-width": 2.5, visibility: "hidden" });
  host.appendChild(svg);
  const tip = el("div", { class: "tip" }); host.appendChild(tip);
  function show(cx) {
    const r = host.getBoundingClientRect();
    let i = Math.round(((cx - r.left) - ml) / ((W - ml - mr) / Math.max(pts.length - 1, 1)));
    i = Math.max(0, Math.min(pts.length - 1, i));
    mark.setAttribute("cx", x(i)); mark.setAttribute("cy", y(pts[i])); mark.setAttribute("visibility", "visible");
    const t = i ? tr[i - 1] : null; tip.textContent = "";
    tip.appendChild(el("div", { class: "num " + cls(pts[i]) }, sgn(pts[i])));
    tip.appendChild(el("div", { class: "muted" }, t ? "Trade " + i + " · " + short(t.d) + " " + t.x + " · " + sgn(t.p) : "Start"));
    tip.style.display = "block";
    const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - w, x(i) - w / 2)) + "px"; tip.style.top = Math.max(0, y(pts[i]) - 56) + "px";
  }
  svg.addEventListener("pointermove", e => show(e.clientX));
  svg.addEventListener("pointerdown", e => show(e.clientX));
  svg.addEventListener("pointerleave", () => { tip.style.display = "none"; mark.setAttribute("visibility", "hidden"); });
}

function renderCal() {
  const allDays = stats(ALL).byDay;
  const [Y, M] = TODAY.split("-").map(Number);
  $("calTitle").textContent = "Daily P&L · " + MON[M - 1] + " " + Y;
  const r = $("cal"); r.textContent = "";
  ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(d => r.appendChild(el("div", { class: "dow" }, d)));
  const off = (new Date(Y, M - 1, 1).getDay() + 6) % 7, cnt = new Date(Y, M, 0).getDate();
  const maxAbs = Math.max(1, ...Object.values(allDays).map(Math.abs));
  for (let i = 0; i < off; i++) r.appendChild(el("div", { class: "cell blank" }));
  for (let d = 1; d <= cnt; d++) {
    const key = Y + "-" + String(M).padStart(2, "0") + "-" + String(d).padStart(2, "0"), wd = (off + d - 1) % 7;
    const has = key in allDays;
    const hol = HOLIDAYS[key];
    const c = el(has ? "button" : "div", { class: "cell" + (wd > 4 || hol ? " off" : "") + (has ? " has" : "") + (key === TODAY ? " today" : "") + (key === DAY ? " sel" : "") });
    c.appendChild(el("div", { class: "d" }, String(d)));
    if (hol && !has) { c.appendChild(el("div", { class: "hol" }, "Holiday")); c.title = hol; }
    if (has) {
      const p = allDays[key], pct = 18 + Math.round(Math.abs(p) / maxAbs * 42);
      c.style.background = "color-mix(in srgb, " + (p >= 0 ? "#3ccf91" : "#ff6b63") + " " + pct + "%, #17171d)";
      c.appendChild(el("div", { class: "v" }, (p < 0 ? "-" : "+") + (Math.abs(p) >= 1000 ? (Math.abs(p) / 1000).toFixed(1) + "k" : f0(p))));
      c.setAttribute("aria-label", long(key) + ", " + sgn(p));
      c.addEventListener("click", () => { DAY = DAY === key ? null : key; renderCal(); renderList(); $("list").scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" }); });
    }
    r.appendChild(c);
  }
}

function renderList() {
  const tr = DAY ? ALL.filter(t => t.d === DAY) : ALL.filter(inRange);
  $("listTitle").textContent = DAY ? "Trades · " + long(DAY) : "Trades · " + { today: "Today", week: "This week", month: "This month", all: "All" }[RANGE];
  $("clearDay").hidden = !DAY;
  const r = $("list"); r.textContent = "";
  if (!tr.length) { const e = el("div", { class: "empty" }); e.appendChild(el("span", { class: "big" }, "⏳")); e.appendChild(document.createTextNode(RANGE === "today" && !DAY ? "No trades yet today. The agent is watching the market." : "No trades in this period.")); r.appendChild(e); return; }
  tr.slice().reverse().forEach((t, i) => {
    const k = el("div", { class: "tr " + (t.p > 0 ? "w" : t.p < 0 ? "l" : "") }); k.style.animationDelay = (RM ? 0 : i * 40) + "ms";
    const type = t.s.slice(-2);
    k.appendChild(el("span", { class: "side " + type }, type));
    const m = el("div", { class: "mid" }); m.appendChild(el("div", { class: "sym" }, t.s));
    m.appendChild(el("div", { class: "meta" }, short(t.d) + " · " + t.x + " · qty " + t.q + " · " + f2(t.e) + " → " + f2(t.o)));
    k.appendChild(m);
    const pl = el("div", { class: "pl" }); pl.appendChild(el("div", { class: "v " + cls(t.p) }, sgn(t.p)));
    pl.appendChild(el("span", { class: "chip " + t.r }, t.r.replace(/_/g, " "))); k.appendChild(pl);
    r.appendChild(k);
  });
}

function renderShare() {
  const td = ALL.filter(t => t.d === TODAY), p = td.reduce((s, t) => s + t.p, 0);
  const msg = td.length ? "Agenthrive Algo today (" + short(TODAY) + "): " + sgn(p) + " from " + td.length + (td.length === 1 ? " trade" : " trades") + ". Live Nifty options dashboard: "
    : "Agenthrive Algo, live Nifty options trading dashboard: ";
  $("share").href = "https://wa.me/?text=" + encodeURIComponent(msg + location.href.split("#")[0]);
}

function render(animate) {
  const tr = ALL.filter(inRange), S = stats(tr);
  renderHero(S); renderKpis(S); renderHl(S, tr); renderChart(tr, animate); renderList(); renderShare();
}

document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll(".tabs button").forEach(x => x.setAttribute("aria-selected", x === b ? "true" : "false"));
  RANGE = b.dataset.r; DAY = null; renderCal(); render(true);
}));
$("clearDay").addEventListener("click", () => { DAY = null; renderCal(); renderList(); });

function start(data) {
  if (data.holidays && typeof data.holidays === "object") Object.assign(HOLIDAYS, data.holidays);
  DATA = data; ALL =(data.trades || []).slice().sort((a, b) => (a.d + a.x).localeCompare(b.d + b.x));
  market(); setInterval(() => { const d = TODAY; market(); if (d !== TODAY) { renderCal(); render(false); } }, 30000);
  $("updated").textContent = data.updated ? "Data updated " + data.updated + "." : "";
  renderCal(); render(true);
  let w = $("chart").clientWidth;
  if ("ResizeObserver" in window) new ResizeObserver(() => { const n = $("chart").clientWidth; if (n !== w) { w = n; renderChart(ALL.filter(inRange), false); } }).observe($("chart"));
}
fetch("trades.json", { cache: "no-store" }).then(r => r.json()).then(start).catch(() => { market(); start({ trades: [] }); $("updated").textContent = "Could not load trade data."; });
