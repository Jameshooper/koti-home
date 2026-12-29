/* Koti Power tab: 15-minute electricity per day, with zoom, day stepping and a lane that
 * shows when the chosen big appliances were running.
 *
 * Read-only. It asks Home Assistant for history and statistics, and the Helen Energy and
 * Tampere Sähkö integrations for their quarter-hour readings. It switches nothing.
 * Wording rule: appliances are "on at the same time", never blamed for the usage. */
import {
  TZ, mergeSources, dayBounds, dayBars, detectRuns, devicesAt, clampWindow, zoomWindow, dayStats,
} from "./power-data.js";

const QUARTER = 900000, HOUR = 3600000;
const BAD = new Set(["unavailable", "unknown", "", undefined, null]);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSS = `
.pv { --pv-d0: #d9480f; --pv-d1: #1c7ed6; --pv-d2: #7048e8; --pv-d3: #0b7285; --pv-d4: #c2255c;
  --pv-bar: #8896ab; --pv-cheap: #2f9e5f; --pv-hatch: #8896ab; max-width: 1100px; margin: 0 auto; padding: 12px 12px 40px; }
:host([dark]) .pv { --pv-d0: #ff922b; --pv-d1: #4dabf7; --pv-d2: #9775fa; --pv-d3: #3bc9db; --pv-d4: #f06595;
  --pv-bar: #8d9bb3; --pv-cheap: #4cc387; --pv-hatch: #93a0b6; }
.pv-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
.pv-head button, .pv-zoom button { min-width: 44px; min-height: 44px; border-radius: 14px; border: 1px solid var(--k-line);
  background: var(--k-card); color: var(--k-ink); font: inherit; font-size: 18px; cursor: pointer; }
.pv-head .pv-day { flex: 1; text-align: center; font-weight: 600; min-width: 130px; }
.pv-head .pv-today { font-size: 15px; padding: 0 14px; }
.pv-stats { display: flex; gap: 6px 18px; flex-wrap: wrap; color: var(--k-muted); margin-bottom: 8px; }
.pv-stats b { color: var(--k-ink); font-size: 18px; }
.pv-card { background: var(--k-card); border: 1px solid var(--k-line); border-radius: var(--k-radius); padding: 10px 10px 6px; }
.pv-chart { touch-action: pan-y; user-select: none; -webkit-user-select: none; outline: none; }
.pv-chart:focus-visible { box-shadow: 0 0 0 2px var(--k-blue); border-radius: 12px; }
.pv-chart svg { display: block; width: 100%; height: auto; overflow: visible; }
.pv-chart text { fill: var(--k-muted); font-size: 12px; font-family: inherit; }
.pv-chart .pv-note { fill: var(--k-ink); font-size: 12px; }
.pv-info { min-height: 44px; padding: 6px 4px; color: var(--k-ink); font-size: 14px; }
.pv-info span { color: var(--k-muted); }
.pv-legend { display: flex; gap: 4px 16px; flex-wrap: wrap; padding: 2px 4px 8px; font-size: 13px; color: var(--k-muted); }
.pv-legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; margin-right: 6px; }
.pv-sofar { flex-basis: 100%; font-size: 14px; }
.pv-head button:disabled { opacity: .45; cursor: default; }
.pv-zoom { display: flex; gap: 8px; justify-content: flex-end; padding: 0 2px 4px; }
.pv-msg { text-align: center; color: var(--k-muted); padding: 36px 12px; }
.pv-msg b { display: block; color: var(--k-ink); font-size: 18px; margin-bottom: 4px; }
.pv-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
`;

const localParts = (ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
};
const hhmm = (ms) => { const { min } = localParts(ms); return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`; };
const shiftDay = (day, n) => { const [y, m, d] = day.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const dayTitle = (day, lang) => new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
  .format(new Date(`${day}T12:00:00Z`));
const niceMax = (v) => { const steps = [0.5, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30]; return steps.find((s) => s >= v) || Math.ceil(v / 10) * 10; };
const fmt = (v, d, lang) => v.toLocaleString(lang, { maximumFractionDigits: d, minimumFractionDigits: d });

export function createPowerView(root, ctx) {
  const state = {
    day: localParts(Date.now()).day, win: null, sel: null, width: 360,
    cache: new Map(), runsCache: new Map(), priceCache: new Map(), loading: false, token: 0, loadedAt: 0, dead: false,
  };
  const lang = () => (ctx().hass.locale && ctx().hass.locale.language) || "en";
  const cfg = () => ctx().cfg || {};
  const isToday = () => state.day === localParts(Date.now()).day;

  root.innerHTML = `<style>${CSS}</style><div class="pv">
    <div class="pv-head"><button data-pv="prev" aria-label="Previous day">‹</button><div class="pv-day" aria-live="polite"></div>
      <button data-pv="next" aria-label="Next day">›</button><button class="pv-today" data-pv="today">Today</button></div>
    <div class="pv-stats"></div>
    <div class="pv-card">
      <div class="pv-zoom"><button data-pv="out" aria-label="Zoom out">−</button><button data-pv="in" aria-label="Zoom in">+</button></div>
      <div class="pv-chart" tabindex="0" role="img"></div>
      <div class="pv-info" aria-live="polite"></div>
      <div class="pv-legend"></div>
    </div>
    <div class="pv-msg" hidden></div><div class="pv-sr" aria-live="polite"></div></div>`;
  const q = (s) => root.querySelector(s);
  const chart = q(".pv-chart");

  /* ---------- loading ---------- */
  async function fetchIntervals(day) {
    const { from, to } = dayBounds(day);
    const hass = ctx().hass, args = { start: new Date(from).toISOString(), end: new Date(to).toISOString() };
    const [h, t] = await Promise.allSettled([
      hass.callWS({ type: "helen_energy/intervals", ...args }),
      hass.callWS({ type: "tampere_sahko/intervals", ...args }),
    ]);
    if (h.status === "rejected" && t.status === "rejected") return { failed: true, intervals: [] };
    return {
      failed: false,
      intervals: mergeSources(h.status === "fulfilled" ? h.value.intervals : [], t.status === "fulfilled" ? t.value.intervals : []),
    };
  }

  async function fetchRuns(day) {
    const ids = cfg().power_devices || [];
    if (!ids.length) return {};
    const { from, to } = dayBounds(day), now = Date.now(), end = Math.min(to, now);
    if (end <= from) return Object.fromEntries(ids.map((id) => [id, { runs: [], ok: false }]));
    let res = {};
    try {
      res = await ctx().hass.callWS({
        type: "history/history_during_period", start_time: new Date(from).toISOString(), end_time: new Date(end).toISOString(),
        entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false,
      });
    } catch (e) { res = {}; }
    const on = cfg().power_on_watts || 300, out = {};
    for (const id of ids) {
      const rows = (res[id] || []).map((r) => ({
        state: r.s ?? r.state,
        t: r.lu !== undefined ? r.lu * 1000 : Date.parse(r.last_updated || r.last_changed),
      })).filter((r) => Number.isFinite(r.t));
      out[id] = { runs: detectRuns(rows, on, end), ok: rows.some((r) => !BAD.has(r.state)) };
    }
    return out;
  }

  /* { hours: price by hour, quarters: today's own quarter-hours, line: below this a price is cheap, month: whether
   * the line is the month's average }. The line is the one the Today page uses, so "cheap" means the same there. */
  async function fetchPrices(day) {
    const id = cfg().price, hass = ctx().hass;
    if (!id) return null;
    const hours = await fetchHours(day), today = day === localParts(Date.now()).day, { from, to } = dayBounds(day);
    const scale = scaleOf(id), a = today && hass.states[id] && (hass.states[id].attributes.today || hass.states[id].attributes.raw_today);
    let quarters = Array.isArray(a) ? a.map((x) => parseFloat(typeof x === "object" && x ? x.value ?? x.price : x) * scale) : null;
    if (quarters && (quarters.length !== (to - from) / QUARTER || !quarters.every(Number.isFinite))) quarters = null;
    let line = null;
    const avg = cfg().price_average && hass.states[cfg().price_average] ? parseFloat(hass.states[cfg().price_average].state) : NaN;
    if (day.slice(0, 7) === localParts(Date.now()).day.slice(0, 7)) { if (Number.isFinite(avg)) line = avg * scale; }
    else {
      try {
        const [y, m] = day.split("-").map(Number), next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
        const res = await hass.callWS({
          type: "recorder/statistics_during_period", start_time: new Date(dayBounds(`${day.slice(0, 7)}-01`).from).toISOString(),
          end_time: new Date(dayBounds(next).from).toISOString(), statistic_ids: [id], period: "month", types: ["mean"],
        });
        const row = (res[id] || [])[0];
        if (row && Number.isFinite(row.mean)) line = row.mean * scale;
      } catch (e) { /* the day's own average then */ }
    }
    const month = line !== null;
    if (!month) {
      const own = quarters || (hours ? [...hours.values()] : []);
      if (own.length) line = own.reduce((p, q) => p + q, 0) / own.length;
    }
    return { hours, quarters, line, month };
  }

  const scaleOf = (id) => { const s = ctx().hass.states[id]; return /c|snt/i.test((s && s.attributes.unit_of_measurement) || "") ? 1 : 100; };

  async function fetchHours(day) {
    const id = cfg().price, hass = ctx().hass;
    const scale = scaleOf(id);
    const { from, to } = dayBounds(day);
    try {
      const res = await hass.callWS({
        type: "recorder/statistics_during_period", start_time: new Date(from).toISOString(), end_time: new Date(to).toISOString(),
        statistic_ids: [id], period: "hour", types: ["mean"],
      });
      const rows = res[id] || [], map = new Map();
      for (const r of rows) {
        const t = typeof r.start === "number" ? r.start : Date.parse(r.start);
        if (Number.isFinite(t) && Number.isFinite(r.mean)) map.set(t, r.mean * scale);
      }
      if (map.size) return map;
    } catch (e) { /* the tint and cost are optional */ }
    if (day === localParts(Date.now()).day) {
      const a = hass.states[id] && (hass.states[id].attributes.today || hass.states[id].attributes.raw_today);
      if (Array.isArray(a)) {
        const v = a.map((x) => parseFloat(typeof x === "object" && x ? x.value ?? x.price : x));
        if (v.length === 24 && v.every(Number.isFinite)) return new Map(v.map((p, i) => [from + i * HOUR, p * scale]));
      }
    }
    return null;
  }

  async function load(force = false) {
    const day = state.day, today = isToday(), token = ++state.token;
    const stale = today && Date.now() - state.loadedAt > 300000;
    const cached = state.cache.get(day);
    if (!force && cached && !cached.failed && !stale && (!today || state.runsCache.has(day))) { draw(); return; }
    state.loading = true; draw();
    const [data, runs, prices] = await Promise.all([fetchIntervals(day), fetchRuns(day), fetchPrices(day)]);
    if (state.dead) return;
    const had = state.cache.get(day);
    if (!data.failed || !had || had.failed) state.cache.set(day, data);
    state.runsCache.set(day, runs);
    state.priceCache.set(day, prices);
    if (today) state.loadedAt = Date.now();
    state.loading = false;
    if (token === state.token) draw();
  }

  /* ---------- drawing ---------- */
  function draw() {
    if (state.dead) return;
    const l = lang(), bounds = dayBounds(state.day);
    if (!state.win || state.win.from < bounds.from || state.win.to > bounds.to) state.win = { from: bounds.from, to: bounds.to };
    q(".pv-day").textContent = dayTitle(state.day, l);
    q('[data-pv="next"]').disabled = q(".pv-today").disabled = isToday();
    const data = state.cache.get(state.day), msg = q(".pv-msg"), card = q(".pv-card"), stats = q(".pv-stats");
    if (!data) {
      msg.hidden = false; card.hidden = true; stats.innerHTML = "";
      msg.innerHTML = `<b>${state.loading ? "Loading…" : "No data"}</b>`;
      return;
    }
    if (data.failed) {
      msg.hidden = false; card.hidden = true; stats.innerHTML = "";
      msg.innerHTML = "<b>No electricity data</b>Update the Helen Energy and Tampere Sähkö integrations to see this.";
      return;
    }
    const now = Date.now();
    const { bars, lastReadingEnd, hoursBehind } = dayBars(data.intervals, state.day, now);
    if (!bars.some((b) => b.kwh !== null)) {
      msg.hidden = false; card.hidden = true; stats.innerHTML = "";
      msg.innerHTML = "<b>No readings for this day yet.</b>";
      return;
    }
    msg.hidden = true; card.hidden = false;
    const price = state.priceCache.get(state.day) || {}, prices = price.hours || null, charges = cfg().kwh_charges || 0;
    const s = dayStats(bars, prices, charges);
    stats.innerHTML = `<span><b>${fmt(s.kwh, 1, l)}</b> kWh</span>${s.cost !== null ? `<span>≈ <b>€${fmt(s.cost, 2, l)}</b></span>` : ""}`
      + (s.peak ? `<span>Peak <b>${fmt(s.peak.kw, 1, l)}</b> kW at ${hhmm(s.peak.t)}</span>` : "");
    if (isToday() && lastReadingEnd !== null && lastReadingEnd < now) stats.innerHTML += `<span class="pv-sofar">So far, up to ${hhmm(lastReadingEnd)}</span>`;
    const priceAt = (t) => price.quarters ? price.quarters[Math.floor((t - bounds.from) / QUARTER)] : prices ? prices.get(t - (t % HOUR)) : undefined;
    const isCheap = (t) => { const p = priceAt(t); return p !== undefined && price.line !== null && price.line !== undefined && p < price.line; };

    // Geometry
    const W = Math.max(280, state.width), H = 200, pad = { l: 34, r: 8, t: 16, b: 22 };
    const devIds = cfg().power_devices || [], lanes = devIds.length, laneH = 32;
    const total = H + (lanes ? lanes * laneH + 8 : 0);
    const { from, to } = state.win, span = to - from, plotW = W - pad.l - pad.r;
    const x = (t) => pad.l + ((t - from) / span) * plotW;
    const vis = bars.filter((b) => b.t + QUARTER > from && b.t < to);
    const peak = Math.max(0.5, ...vis.map((b) => b.kw || 0));
    const yMax = niceMax(peak), y = (kw) => pad.t + (1 - kw / yMax) * (H - pad.t - pad.b);
    const bw = Math.max(1, (QUARTER / span) * plotW - (span <= 8 * HOUR ? 2 : 0.6));
    let g = `<defs><pattern id="pv-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="var(--pv-hatch)" stroke-width="2" opacity=".55"/></pattern>
      <clipPath id="pv-clip"><rect x="${pad.l}" y="0" width="${plotW}" height="${total}"/></clipPath></defs>`;
    for (let i = 0; i <= 4; i++) {
      const v = (yMax * i) / 4, yy = y(v);
      g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}" stroke="var(--k-line)" stroke-width="1"/>`
        + `<text x="${pad.l - 4}" y="${yy + 4}" text-anchor="end">${fmt(v, yMax < 3 ? 1 : 0, l)}</text>`;
    }
    g += `<text x="2" y="9" font-size="10">kW</text><g clip-path="url(#pv-clip)">`;
    for (const b of vis) {
      if (b.kw === null) continue;
      const cheap = isCheap(b.t);
      const bx = x(b.t), by = y(b.kw), bh = Math.max(0.5, y(0) - by);
      const sel = state.sel === b.t ? ' stroke="var(--k-ink)" stroke-width="1.5"' : "";
      g += b.hourly
        ? `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="url(#pv-hatch)" stroke="var(--pv-hatch)" stroke-width=".6"${sel}/>`
        : `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="1" fill="${cheap ? "var(--pv-cheap)" : "var(--pv-bar)"}"${sel}/>`;
    }
    if (isToday() && lastReadingEnd !== null && lastReadingEnd < now) {
      const px = x(lastReadingEnd), pw = x(Math.min(now, bounds.to)) - px;
      g += `<rect x="${px}" y="${pad.t}" width="${Math.max(0, pw)}" height="${H - pad.t - pad.b}" fill="url(#pv-hatch)" opacity=".5"/>`
        + (pw > 100 ? `<text class="pv-note" x="${px + 6}" y="${H - pad.b - 34}">Waiting for meter data</text>`
          + `<text class="pv-note" x="${px + 6}" y="${H - pad.b - 20}">(about ${Math.round(hoursBehind)} h behind)</text>` : "");
    }
    g += "</g>";
    // x axis: labels at local round times, spaced at least 52 px apart
    const stepMin = [15, 30, 60, 120, 180, 360].find((m) => ((m * 60000) / span) * plotW >= 52) || 360;
    let lastLabel = -1e9;
    for (let t = Math.ceil(from / QUARTER) * QUARTER; t <= to; t += QUARTER) {
      if (localParts(t).min % stepMin !== 0) continue;
      const tx = x(t);
      if (tx - lastLabel < 40) continue;
      lastLabel = tx;
      g += `<line x1="${tx}" x2="${tx}" y1="${H - pad.b}" y2="${H - pad.b + 4}" stroke="var(--k-muted)"/>`
        + `<text x="${tx}" y="${H - 6}" text-anchor="middle">${hhmm(t)}</text>`;
    }
    // device lane
    const runs = state.runsCache.get(state.day) || {};
    const names = (id) => esc(String((ctx().hass.states[id] && ctx().hass.states[id].attributes.friendly_name) || id).replace(/\s+power$/i, ""));
    const colour = (i) => `var(--pv-d${i % 5})`;
    if (lanes) {
      g += `<g clip-path="url(#pv-clip)">`;
      for (let k = 0; k < lanes; k++) {
        const gy = H + 4 + k * laneH + 24;
        g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${gy}" y2="${gy}" stroke="var(--k-line)" stroke-dasharray="2 4"/>`;
      }
      devIds.forEach((id, i) => {
        const ly = H + 4 + i * laneH + 24, r = (runs[id] || {}).runs || [];
        for (const [a, b] of r) {
          if (b < from || a > to) continue;
          g += `<line x1="${x(Math.max(a, from))}" x2="${x(Math.min(b, to))}" y1="${ly}" y2="${ly}" stroke="${colour(i)}" stroke-width="4" stroke-linecap="round"/>`;
          if (a >= from) g += `<circle cx="${x(a)}" cy="${ly}" r="5" fill="${colour(i)}" stroke="var(--k-card)" stroke-width="1.5"/>`;
        }
      });
      g += "</g>";
      devIds.forEach((id, i) => {
        const { runs: r = [], ok } = runs[id] || {};
        g += `<text class="pv-note" x="${pad.l}" y="${H + 4 + i * laneH + 14}">${names(id)} <tspan fill="var(--k-muted)">${!ok ? "no reading" : r.length ? `${r.length} ${r.length === 1 ? "run" : "runs"}` : "not used"}</tspan></text>`;
      });
    }
    chart.innerHTML = `<svg viewBox="0 0 ${W} ${total}" aria-hidden="true">${g}</svg>`;
    chart.setAttribute("aria-label", `Electricity use ${dayTitle(state.day, l)}: ${fmt(s.kwh, 1, l)} kWh`);

    // legend, info, screen-reader summary
    q(".pv-legend").innerHTML = price.line === null || price.line === undefined ? "" :
      `<span><i style="background:var(--pv-cheap)"></i>Below the ${price.month ? "month" : "day"}'s average price, ${fmt(price.line, 2, l)} c</span><span><i style="background:var(--pv-bar)"></i>Above it</span>`;
    const sb = state.sel === null ? null : bars.find((b) => b.t === state.sel);
    if (sb) {
      const on = devicesAt(Object.fromEntries(devIds.map((id) => [id, (runs[id] || {}).runs || []])), sb.t, sb.t + QUARTER);
      q(".pv-info").innerHTML = `<b>${hhmm(sb.t)}–${hhmm(sb.t + QUARTER)}</b> · ` + (sb.kwh === null
        ? (sb.pending ? "<span>waiting for meter data</span>" : "<span>no reading</span>")
        : `${fmt(sb.kwh, 2, l)} kWh · ${fmt(sb.kw, 1, l)} kW${sb.hourly ? " <span>(hourly average only)</span>" : ""}`)
        + (on.length ? `<br><span>On at the same time: ${on.map(names).join(", ")}</span>` : "");
    } else {
      q(".pv-info").innerHTML = "<span>Tap a bar for details. Pinch, scroll or use + and − to zoom."
        + (bars.some((b) => b.hourly) ? " Hatched bars: the meter gave one value per hour then (before 15 Dec), shown flat." : "")
        + (isToday() && lastReadingEnd !== null && lastReadingEnd < now ? ` Hatched area: waiting for meter data (about ${Math.round(hoursBehind)} h behind).` : "") + "</span>";
    }
    q(".pv-sr").textContent = `${dayTitle(state.day, l)}: ${fmt(s.kwh, 1, l)} kWh` + (s.peak ? `, peak ${fmt(s.peak.kw, 1, l)} kW at ${hhmm(s.peak.t)}` : "")
      + devIds.map((id) => { const r = (runs[id] || {}).runs || []; return r.length ? `. ${String((ctx().hass.states[id] && ctx().hass.states[id].attributes.friendly_name) || id).replace(/\s+power$/i, "")} on at ${r.map(([a]) => hhmm(a)).join(", ")}` : ""; }).join("");
  }

  /* ---------- actions ---------- */
  const setDay = (day) => { state.day = day; state.win = null; state.sel = null; load(); };
  const step = (n) => setDay(shiftDay(state.day, n));
  const zoom = (factor, anchor) => {
    const b = dayBounds(state.day), w = state.win || b;
    state.win = zoomWindow(w, b, factor, anchor ?? (w.from + w.to) / 2);
    draw();
  };
  const moveSel = (n) => {
    const b = dayBounds(state.day), cur = state.sel ?? state.win.from;
    state.sel = Math.min(Math.max(cur + n * QUARTER, b.from), b.to - QUARTER);
    if (state.sel < state.win.from || state.sel + QUARTER > state.win.to) {
      const w = state.win, shift = state.sel < w.from ? state.sel - w.from : state.sel + QUARTER - w.to;
      state.win = clampWindow({ from: w.from + shift, to: w.to + shift }, b);
    }
    draw();
  };

  root.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-pv]");
    if (!b) return;
    const a = b.dataset.pv;
    if (a === "prev") step(-1);
    else if (a === "next") { if (state.day < localParts(Date.now()).day) step(1); }
    else if (a === "today") setDay(localParts(Date.now()).day);
    else if (a === "in") zoom(0.5);
    else if (a === "out") zoom(2);
  });
  chart.addEventListener("keydown", (ev) => {
    const k = ev.key;
    if (k === "ArrowLeft") moveSel(-1);
    else if (k === "ArrowRight") moveSel(1);
    else if (k === "+" || k === "=") zoom(0.5, state.sel ?? undefined);
    else if (k === "-") zoom(2, state.sel ?? undefined);
    else if (k === "PageUp") step(-1);
    else if (k === "PageDown") { if (state.day < localParts(Date.now()).day) step(1); }
    else return;
    ev.preventDefault();
  });

  // Pointer gestures: tap selects, drag pans, two fingers pinch, a swipe at full zoom changes day.
  const ptrs = new Map();
  let startX = 0, startWin = null, pinch0 = 0, moved = false;
  const plot = () => { const r = chart.getBoundingClientRect(); const sc = Math.max(280, state.width) / r.width; return { r, sc, padL: 34 * 1 / sc, plotW: (Math.max(280, state.width) - 42) / sc }; };
  const timeAt = (clientX) => { const p = plot(); return state.win.from + ((clientX - p.r.left - p.padL) / p.plotW) * (state.win.to - state.win.from); };
  chart.addEventListener("pointerdown", (ev) => {
    if (!state.win) return;
    chart.setPointerCapture(ev.pointerId);
    ptrs.set(ev.pointerId, ev.clientX);
    startX = ev.clientX; startWin = { ...state.win }; moved = false;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.abs(a - b); }
  });
  chart.addEventListener("pointermove", (ev) => {
    if (!ptrs.has(ev.pointerId) || !startWin) return;
    ptrs.set(ev.pointerId, ev.clientX);
    const b = dayBounds(state.day);
    if (ptrs.size === 2) {
      const [a, c] = [...ptrs.values()], dist = Math.abs(a - c);
      if (pinch0 > 10 && dist > 10) {
        moved = true;
        const mid = timeAt((a + c) / 2);
        state.win = zoomWindow(startWin, b, pinch0 / dist, mid);
        draw();
      }
      return;
    }
    const dx = ev.clientX - startX;
    if (Math.abs(dx) > 6) moved = true;
    const full = startWin.to - startWin.from >= b.to - b.from - 1;
    if (!full && moved) {
      const dt = -(dx / plot().plotW) * (startWin.to - startWin.from);
      state.win = clampWindow({ from: startWin.from + dt, to: startWin.to + dt }, b);
      draw();
    }
  });
  const end = (ev) => {
    if (!ptrs.has(ev.pointerId)) return;
    const wasOne = ptrs.size === 1;
    ptrs.delete(ev.pointerId);
    if (!wasOne || !startWin) return;
    const b = dayBounds(state.day), full = startWin.to - startWin.from >= b.to - b.from - 1, dx = ev.clientX - startX;
    if (ev.type === "pointercancel") return;
    if (!moved) {
      const t = timeAt(ev.clientX), qt = Math.floor(t / QUARTER) * QUARTER;
      state.sel = qt >= b.from && qt < b.to ? qt : null;
      draw(); chart.focus({ preventScroll: true });
    } else if (full && Math.abs(dx) > 60) {
      if (dx > 0) step(-1); else if (state.day < localParts(Date.now()).day) step(1);
    }
  };
  chart.addEventListener("pointerup", end);
  chart.addEventListener("pointercancel", end);
  chart.addEventListener("wheel", (ev) => {
    if (!state.win) return;
    ev.preventDefault();
    zoom(ev.deltaY < 0 ? 0.8 : 1.25, timeAt(ev.clientX));
  }, { passive: false });

  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => {
    const w = Math.round(chart.getBoundingClientRect().width);
    if (w > 0 && Math.abs(w - state.width) > 4) { state.width = w; draw(); }
  }) : null;
  if (ro) ro.observe(chart);

  load();
  return {
    update() { if (!state.dead && isToday() && !state.loading && Date.now() - state.loadedAt > 300000) load(); },
    destroy() { state.dead = true; if (ro) ro.disconnect(); root.replaceChildren(); },
  };
}
