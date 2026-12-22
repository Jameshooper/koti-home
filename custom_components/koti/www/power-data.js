/* Koti Power tab: the logic with no drawing in it, so it can be tested with `node --test`.
 * Times are epoch milliseconds (UTC). Days are local "YYYY-MM-DD" in the home's time zone. */

/* The meter reported hourly until this local date. Before it, every hour's value is repeated
 * four times in the quarter-hour series: those hours are hourly only, not 15-minute readings. */
export const QUARTER_FROM = "2026-12-15";
export const TZ = "Europe/Helsinki";

const QUARTER = 900000;
const HOUR = 3600000;
const MIN_WINDOW = 2 * HOUR;

function offsetMs(tz, ms) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
    - Math.floor(ms / 1000) * 1000;
}

function localMidnight(day, tz) {
  const [y, m, d] = day.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  return utc - offsetMs(tz, utc - offsetMs(tz, utc));
}

function nextDay(day) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/* The start and end of a local day, and how many quarter-hours it has (92, 96 or 100). */
export function dayBounds(day, tz = TZ) {
  const from = localMidnight(day, tz), to = localMidnight(nextDay(day), tz);
  return { from, to, quarters: Math.round((to - from) / QUARTER) };
}

/* Merge Helen's and Tampere Sähkö's [startIso, kWh] rows. Tampere Sähkö wins on the same start.
 * Marks the hours that are only hourly values spread over four quarters. */
export function mergeSources(helen, tampere, tz = TZ) {
  const byTime = new Map();
  for (const [start, kwh] of helen || []) byTime.set(Date.parse(start), kwh);
  for (const [start, kwh] of tampere || []) byTime.set(Date.parse(start), kwh);
  const out = [...byTime].sort((a, b) => a[0] - b[0]).map(([t, kwh]) => ({ t, kwh, hourly: false }));
  const cutoff = localMidnight(QUARTER_FROM, tz);
  const hours = new Map();
  for (const i of out) {
    if (i.t >= cutoff) continue;
    const h = i.t - (i.t % HOUR);
    if (!hours.has(h)) hours.set(h, []);
    hours.get(h).push(i);
  }
  for (const group of hours.values()) {
    if (group.length === 4 && group.every((i) => Math.abs(i.kwh - group[0].kwh) < 1e-9)) {
      group.forEach((i) => { i.hourly = true; });
    }
  }
  return out;
}

/* One bar per quarter of the local day. A quarter with no reading has kwh null; it is pending
 * when it lies between the last reading of the day and now, which the meter has not sent yet. */
export function dayBars(intervals, day, nowMs, tz = TZ) {
  const { from, to } = dayBounds(day, tz);
  const have = new Map();
  for (const i of intervals) if (i.t >= from && i.t < to) have.set(i.t, i);
  const lastStart = have.size ? Math.max(...have.keys()) : null;
  const lastReadingEnd = lastStart === null ? null : lastStart + QUARTER;
  const bars = [];
  for (let t = from; t < to; t += QUARTER) {
    const i = have.get(t);
    const missing = !i;
    const isToday = nowMs >= from && nowMs < to;
    bars.push({
      t,
      kwh: missing ? null : i.kwh,
      kw: missing ? null : i.kwh * 4,
      hourly: missing ? false : i.hourly,
      pending: missing && isToday && t < nowMs && (lastReadingEnd === null || t >= lastReadingEnd),
    });
  }
  const hoursBehind = lastReadingEnd !== null && nowMs >= from && nowMs < to ? (nowMs - lastReadingEnd) / HOUR : null;
  return { bars, lastReadingEnd, hoursBehind };
}

/* Runs [start, end] when a power sensor was above onWatts. rows are {t, state} sorted by t.
 * A run ends when the sensor is off; gaps shorter than gapMs merge; a run still on lasts to now. */
export function detectRuns(rows, onWatts, nowMs, gapMs = 180000) {
  const raw = [];
  let start = null;
  for (const r of rows) {
    const v = parseFloat(r.state);
    const on = Number.isFinite(v) && v > onWatts;
    if (on && start === null) start = r.t;
    if (!on && start !== null) { raw.push([start, r.t]); start = null; }
  }
  if (start !== null) raw.push([start, nowMs]);
  const runs = [];
  for (const run of raw) {
    const last = runs[runs.length - 1];
    if (last && run[0] - last[1] < gapMs) last[1] = run[1];
    else runs.push([...run]);
  }
  return runs;
}

/* Names of the devices with a run overlapping [t0, t1). */
export function devicesAt(runs, t0, t1) {
  return Object.keys(runs).filter((name) => runs[name].some(([a, b]) => a < t1 && b > t0));
}

/* Keep a visible window at least 2 hours wide and inside the day. */
export function clampWindow(win, day, minMs = MIN_WINDOW) {
  const width = Math.min(Math.max(win.to - win.from, minMs), day.to - day.from);
  const from = Math.min(Math.max(win.from, day.from), day.to - width);
  return { from, to: from + width };
}

/* Zoom by factor (below 1 zooms in) keeping anchorMs at the same place on screen. */
export function zoomWindow(win, day, factor, anchorMs) {
  const width = win.to - win.from;
  const share = (anchorMs - win.from) / width;
  const next = width * factor;
  const from = anchorMs - share * next;
  return clampWindow({ from, to: from + next }, day);
}

/* Totals for the bars of a day. hourlyPrice maps an hour start to its spot price in c/kWh
 * (or is null); charges is the fixed c/kWh added to it. Cost in euros, null unless every
 * bar with a reading has a price. */
export function dayStats(bars, hourlyPrice, charges) {
  let kwh = 0, peak = null, cost = hourlyPrice ? 0 : null;
  for (const b of bars) {
    if (b.kwh === null) continue;
    kwh += b.kwh;
    if (!peak || b.kw > peak.kw) peak = { t: b.t, kw: b.kw };
    if (cost !== null) {
      const price = hourlyPrice.get(b.t - (b.t % HOUR));
      cost = price === undefined ? null : cost + (b.kwh * (price + charges)) / 100;
    }
  }
  let avgPrice = null;
  if (hourlyPrice) {
    const seen = new Set(bars.map((b) => b.t - (b.t % HOUR)));
    const prices = [...seen].map((h) => hourlyPrice.get(h)).filter((p) => p !== undefined);
    if (prices.length) avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
  }
  return { kwh, cost, peak, avgPrice };
}
