import test from "node:test";
import assert from "node:assert/strict";
import {
  QUARTER_FROM, mergeSources, dayBounds, dayBars, detectRuns, devicesAt,
  clampWindow, zoomWindow, dayStats,
} from "../../custom_components/koti/www/power-data.js";

const MIN = 60000, HOUR = 3600000, Q = 900000;
const iso = (ms) => new Date(ms).toISOString().replace(".000Z", "Z");
const D = (s) => Date.parse(s);

test("QUARTER_FROM is the day the meter went to 15 minutes", () => {
  assert.equal(QUARTER_FROM, "2026-12-15");
});

test("mergeSources: Tampere wins on the same start and the result is sorted", () => {
  const t0 = D("2026-12-16T10:00:00Z");
  const out = mergeSources(
    [[iso(t0 + Q), 0.2], [iso(t0), 0.1]],
    [[iso(t0), 0.5], [iso(t0 + 2 * Q), 0.3]],
  );
  assert.deepEqual(out.map((i) => [i.t, i.kwh]), [[t0, 0.5], [t0 + Q, 0.2], [t0 + 2 * Q, 0.3]]);
});

test("mergeSources: four equal quarters before 15 Dec are hourly, after are not", () => {
  const oldHour = D("2026-12-14T10:00:00Z"), newHour = D("2026-12-16T10:00:00Z");
  const rows = (h) => [0, 1, 2, 3].map((i) => [iso(h + i * Q), 0.16125]);
  const out = mergeSources([...rows(oldHour), ...rows(newHour)], []);
  assert.deepEqual(out.filter((i) => i.t < D("2026-12-15T00:00:00Z")).map((i) => i.hourly), [true, true, true, true]);
  assert.deepEqual(out.filter((i) => i.t >= D("2026-12-16T00:00:00Z")).map((i) => i.hourly), [false, false, false, false]);
});

test("mergeSources: unequal quarters before 15 Dec are not hourly", () => {
  const h = D("2026-12-14T10:00:00Z");
  const out = mergeSources([0.1, 0.1, 0.1, 0.2].map((v, i) => [iso(h + i * Q), v]), []);
  assert.ok(out.every((i) => i.hourly === false));
});

test("dayBounds counts quarters, also on the two DST days", () => {
  assert.equal(dayBounds("2026-12-16").quarters, 96);
  assert.equal(dayBounds("2026-10-25").quarters, 100);
  assert.equal(dayBounds("2026-03-29").quarters, 92);
  const b = dayBounds("2026-12-16");
  assert.equal(b.from, D("2026-12-15T22:00:00Z"));
  assert.equal(b.to, D("2026-12-16T22:00:00Z"));
});

test("dayBars: a DST day has every quarter once", () => {
  for (const [day, n] of [["2026-10-25", 100], ["2026-03-29", 92]]) {
    const b = dayBounds(day);
    const intervals = Array.from({ length: n }, (_, i) => ({ t: b.from + i * Q, kwh: 0.1, hourly: false }));
    const { bars } = dayBars(intervals, day, b.to + HOUR);
    assert.equal(bars.length, n);
    assert.equal(new Set(bars.map((x) => x.t)).size, n);
    assert.ok(bars.every((x) => x.kwh === 0.1 && x.kw === 0.4 && x.pending === false));
  }
});

test("dayBars today: the tail after the last reading is null and pending, not zero", () => {
  const b = dayBounds("2026-12-16");
  const have = 40; // 10 hours of readings
  const intervals = Array.from({ length: have }, (_, i) => ({ t: b.from + i * Q, kwh: 0.25, hourly: false }));
  const now = b.from + 16 * HOUR;
  const { bars, lastReadingEnd, hoursBehind } = dayBars(intervals, "2026-12-16", now);
  assert.equal(bars[0].kw, 1);
  assert.equal(bars[have].kwh, null);
  assert.equal(bars[have].kw, null);
  assert.equal(bars[have].pending, true);
  assert.equal(bars[63].pending, true); // last quarter before now
  assert.equal(bars[64].pending, false); // future, not pending
  assert.equal(bars[64].kwh, null);
  assert.equal(lastReadingEnd, b.from + have * Q);
  assert.equal(hoursBehind, 6);
});

test("dayBars: a past day with no readings is all null and nothing is pending", () => {
  const b = dayBounds("2026-12-10");
  const { bars, lastReadingEnd, hoursBehind } = dayBars([], "2026-12-10", b.to + 5 * HOUR);
  assert.equal(bars.length, 96);
  assert.ok(bars.every((x) => x.kwh === null && x.pending === false));
  assert.equal(lastReadingEnd, null);
  assert.equal(hoursBehind, null);
});

const row = (min, state) => ({ t: D("2026-12-16T10:00:00Z") + min * MIN, state });
const T = (min) => D("2026-12-16T10:00:00Z") + min * MIN;

test("detectRuns: one run from above the threshold to back below", () => {
  assert.deepEqual(detectRuns([row(0, "0"), row(10, "1200"), row(40, "0")], 300, T(100)), [[T(10), T(40)]]);
});

test("detectRuns: equal to the threshold is off", () => {
  assert.deepEqual(detectRuns([row(0, "300"), row(10, "300")], 300, T(100)), []);
});

test("detectRuns: a 2 minute dip merges, a 5 minute dip splits", () => {
  const dip = (gap) => detectRuns(
    [row(0, "0"), row(10, "900"), row(30, "0"), row(30 + gap, "900"), row(60, "0")], 300, T(100));
  assert.deepEqual(dip(2), [[T(10), T(60)]]);
  assert.deepEqual(dip(5), [[T(10), T(30)], [T(35), T(60)]]);
});

test("detectRuns: unavailable and unknown count as off, no rows give no runs", () => {
  assert.deepEqual(detectRuns([row(0, "unavailable"), row(5, "unknown"), row(9, "")], 300, T(100)), []);
  assert.deepEqual(detectRuns([], 300, T(100)), []);
  assert.deepEqual(detectRuns([row(0, "900"), row(20, "unavailable")], 300, T(100)), [[T(0), T(20)]]);
});

test("detectRuns: a run still on at the end lasts to now", () => {
  assert.deepEqual(detectRuns([row(0, "0"), row(10, "900")], 300, T(50)), [[T(10), T(50)]]);
});

test("devicesAt names the devices whose runs overlap the interval", () => {
  const runs = { Dishwasher: [[T(0), T(30)]], Oven: [[T(30), T(60)]], Sauna: [] };
  assert.deepEqual(devicesAt(runs, T(10), T(25)), ["Dishwasher"]);
  assert.deepEqual(devicesAt(runs, T(25), T(35)), ["Dishwasher", "Oven"]);
  assert.deepEqual(devicesAt(runs, T(30), T(45)), ["Oven"]); // end is exclusive
});

test("clampWindow keeps at least 2 hours and stays inside the day", () => {
  const day = dayBounds("2026-12-16");
  const small = clampWindow({ from: day.from + HOUR, to: day.from + 2 * HOUR }, day);
  assert.equal(small.to - small.from, 2 * HOUR);
  const out = clampWindow({ from: day.to - HOUR, to: day.to + 5 * HOUR }, day);
  assert.ok(out.from >= day.from && out.to <= day.to);
  assert.deepEqual(clampWindow({ from: day.from - HOUR, to: day.to + HOUR }, day), { from: day.from, to: day.to });
});

test("zoomWindow keeps the anchor at the same place on screen", () => {
  const day = dayBounds("2026-12-16");
  const win = { from: day.from, to: day.to };
  const anchor = day.from + 6 * HOUR;
  const z = zoomWindow(win, day, 0.5, anchor);
  assert.equal(z.to - z.from, 12 * HOUR);
  assert.equal((anchor - z.from) / (z.to - z.from), (anchor - win.from) / (win.to - win.from));
  assert.equal(zoomWindow(win, day, 0.01, anchor).to - zoomWindow(win, day, 0.01, anchor).from, 2 * HOUR);
});

test("dayStats: kWh, peak, and cost only when every hour has a price", () => {
  const h0 = D("2026-12-16T00:00:00Z");
  const bars = [
    { t: h0, kwh: 0.5, kw: 2, hourly: false, pending: false },
    { t: h0 + Q, kwh: 1, kw: 4, hourly: false, pending: false },
    { t: h0 + HOUR, kwh: 0.25, kw: 1, hourly: false, pending: false },
    { t: h0 + HOUR + Q, kwh: null, kw: null, hourly: false, pending: true },
  ];
  const prices = new Map([[h0, 10], [h0 + HOUR, 20]]);
  const s = dayStats(bars, prices, 5);
  assert.equal(s.kwh, 1.75);
  assert.deepEqual(s.peak, { t: h0 + Q, kw: 4 });
  assert.equal(s.avgPrice, 15);
  assert.ok(Math.abs(s.cost - ((1.5 * 15 + 0.25 * 25) / 100)) < 1e-9);
  assert.equal(dayStats(bars, null, 5).cost, null);
  assert.equal(dayStats(bars, new Map([[h0, 10]]), 5).cost, null);
  assert.equal(dayStats([], null, 0).peak, null);
});
