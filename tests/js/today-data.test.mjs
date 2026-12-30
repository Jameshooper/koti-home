import test from "node:test";
import assert from "node:assert/strict";
import { doorState, sensorState, nextEvents, gameDay, todayEvents, pastAsk, pastRows, pastMeans, priceOutlook, fullSince, finishedWords, readPicture, pictureWords, isNews } from "../../custom_components/koti/www/today-data.js";

const base = { hasLock: true, lock: "locked", front: "shut", back: "shut" };

test("locked with both doors shut is secure", () => {
  const d = doorState(base);
  assert.equal(d.secure, true);
  assert.equal(d.headline, "Home is secure.");
  assert.equal(d.title, "Front door locked");
  assert.deepEqual(d.parts, ["Back door shut", "Tap to unlock"]);
});

test("an offline front sensor is never called secure", () => {
  const d = doorState({ ...base, front: "offline" });
  assert.equal(d.secure, false);
  assert.equal(d.cls, "warn");
  assert.equal(d.title, "Front door locked");
  assert.ok(d.parts.includes("Front door sensor offline"));
  assert.equal(d.headline, "Front door sensor is offline.");
});

test("an offline back sensor is not called shut", () => {
  const d = doorState({ ...base, back: "offline" });
  assert.equal(d.secure, false);
  assert.ok(d.parts.includes("Back door sensor offline"));
  assert.ok(!d.parts.includes("Back door shut"));
  assert.equal(d.headline, "Back door sensor is offline.");
});

test("both sensors offline", () => {
  assert.equal(doorState({ ...base, front: "offline", back: "offline" }).headline, "Door sensors are offline.");
});

test("an open door beats an offline sensor", () => {
  const d = doorState({ ...base, front: "offline", back: "open" });
  assert.equal(d.cls, "alert");
  assert.equal(d.headline, "Back door open.");
  assert.equal(doorState({ ...base, front: "open" }).title, "Front door open");
});

test("sensors that were not chosen are not mentioned", () => {
  const d = doorState({ hasLock: true, lock: "locked", front: null, back: null });
  assert.equal(d.secure, true);
  assert.deepEqual(d.parts, ["Tap to unlock"]);
});

test("lock states", () => {
  assert.equal(doorState({ ...base, lock: "unlocked" }).headline, "Front door unlocked.");
  assert.equal(doorState({ ...base, lock: "jammed" }).cls, "alert");
  assert.equal(doorState({ ...base, lock: null }).headline, "Lock offline.");
  assert.equal(doorState({ ...base, waiting: "Unlocking…" }).title, "Unlocking…");
  // Mid-command the page must not promise anything
  assert.equal(doorState({ ...base, waiting: "Unlocking…" }).secure, false);
});

test("without a lock only the sensors count", () => {
  assert.equal(doorState({ hasLock: false, lock: null, front: "shut", back: null }).title, "Doors shut");
  assert.equal(doorState({ hasLock: false, lock: null, front: "offline", back: null }).title, "Front door sensor offline");
  assert.equal(doorState({ hasLock: false, lock: null, front: "offline", back: null }).secure, false);
  assert.equal(doorState({ hasLock: false, lock: null, front: "open", back: null }).title, "A door is open");
});

test("sensorState: missing, unavailable and unknown are offline", () => {
  assert.equal(sensorState(undefined, undefined), null);
  assert.equal(sensorState("binary_sensor.x", undefined), "offline");
  assert.equal(sensorState("binary_sensor.x", { state: "unavailable" }), "offline");
  assert.equal(sensorState("binary_sensor.x", { state: "unknown" }), "offline");
  assert.equal(sensorState("binary_sensor.x", { state: "on" }), "open");
  assert.equal(sensorState("binary_sensor.x", { state: "off" }), "shut");
});

const ev = (member, kind, start, end) => ({ id: start, member, kind, start, end, name: "x" });
test("nextEvents gives each child's next practice and next game, soonest first", () => {
  const now = new Date("2027-01-09T09:00:00");
  const got = nextEvents([
    ev("A", "practice", "2027-01-09T10:00:00"), ev("A", "practice", "2027-01-11T10:00:00"), ev("A", "other", "2027-01-09T09:30:00"), ev("A", "game", "2027-01-16T09:30:00"), ev("A", "game", "2027-02-01T09:30:00"),
    ev("B", "game", "2027-01-08T10:00:00", "2027-01-08T11:00:00"), ev("B", "game", "2027-01-10T13:40:00"),
  ], now);
  assert.deepEqual(got.map((e) => [e.member, e.kind, e.start]), [
    ["A", "practice", "2027-01-09T10:00:00"], ["B", "game", "2027-01-10T13:40:00"], ["A", "game", "2027-01-16T09:30:00"]]);
});

test("a game under way still counts, and bad input gives nothing", () => {
  const now = new Date("2027-01-09T10:30:00");
  assert.equal(nextEvents([ev("A", "game", "2027-01-09T10:00:00", "2027-01-09T11:00:00")], now).length, 1);
  assert.equal(nextEvents([ev("A", "game", "2027-01-09T10:00:00")], now).length, 1); // no end: an hour
  assert.deepEqual(nextEvents(undefined, now), []);
  assert.deepEqual(nextEvents([ev("A", "game", "rubbish")], now), []);
});

test("gameDay says today, tomorrow or the date", () => {
  const now = new Date("2027-01-09T20:00:00");
  assert.equal(gameDay("2027-01-09T21:00:00", now, "en-GB"), "Today 21:00");
  assert.equal(gameDay("2027-01-10T09:30:00", now, "en-GB"), "Tomorrow 09:30");
  assert.match(gameDay("2027-01-16T09:30:00", now, "en-GB"), /^Sat,? 16 Jan 09:30$/);
});

const NOON = new Date(2027, 0, 14, 12, 0);
const timed = (summary, from, to, extra = {}) => ({ summary, start: { dateTime: from }, end: { dateTime: to }, ...extra });
const days = (summary, from, to) => ({ summary, start: { date: from }, end: { date: to } });

test("todayEvents: all-day first, then by time, finished ones marked", () => {
  const got = todayEvents([[
    timed("Dentist", "2027-01-14T14:00:00", "2027-01-14T15:00:00", { location: "Sarvis" }),
    timed("Nurse", "2027-01-14T09:45:00", "2027-01-14T10:45:00"),
  ], [days("Holiday", "2027-01-14", "2027-01-15")]], NOON);
  assert.deepEqual(got.map((e) => [e.time, e.title, e.where, e.done]), [
    ["All day", "Holiday", "", false], ["09:45", "Nurse", "", true], ["14:00", "Dentist", "Sarvis", false]]);
});

test("todayEvents leaves out what myclub wrote, and shows a shared entry once", () => {
  const same = timed("Electrician", "2027-01-14T08:00:00", "2027-01-14T09:00:00");
  const game = timed("Practice", "2027-01-14T16:15:00", "2027-01-14T18:15:00", { description: "x\n[myclub:A|club|1@2027-01-14 16:15:00]" });
  assert.deepEqual(todayEvents([[same, game], [{ ...same, summary: "electrician" }]], NOON).map((e) => e.title), ["Electrician"]);
});

test("todayEvents keeps to today", () => {
  const got = todayEvents([[
    days("Yesterday", "2027-01-13", "2027-01-14"), days("Tomorrow", "2027-01-15", "2027-01-16"), days("Trip", "2027-01-10", "2027-01-20"),
    timed("Night shift", "2027-01-13T22:00:00", "2027-01-14T07:00:00"), timed("Late", "2027-01-14T23:00:00", "2027-01-15T01:00:00"),
    timed("Ended at midnight", "2027-01-13T22:00:00", "2027-01-14T00:00:00"), timed("Away", "2027-01-13T10:00:00", "2027-01-16T10:00:00"),
  ]], NOON);
  assert.deepEqual(got.map((e) => [e.time, e.title]), [["All day", "Away"], ["All day", "Trip"], ["Until 07:00", "Night shift"], ["23:00", "Late"]]);
});

test("todayEvents survives missing ends, titles and rubbish", () => {
  assert.deepEqual(todayEvents(undefined, NOON), []);
  assert.deepEqual(todayEvents([null, [null, {}, { start: { dateTime: "soon" } }]], NOON), []);
  assert.deepEqual(todayEvents([[{ start: { dateTime: "2027-01-14T13:00:00" } }, { start: { date: "2027-01-14" }, summary: " " }]], NOON)
    .map((e) => [e.time, e.title, e.done]), [["All day", "Busy", false], ["13:00", "Busy", false]]);
});

const home = {
  "light.hall": { attributes: {} }, "sensor.tv": { attributes: { device_class: "power" } }, "weather.home": { attributes: {} },
  "binary_sensor.door": { attributes: { device_class: "door" } }, "binary_sensor.hall": { attributes: { device_class: "occupancy" } },
  "binary_sensor.path": { attributes: { device_class: "motion" } }, "person.me": { attributes: {} },
};
const DAY = 86400000;

test("a past day never includes movement, people or things that do not exist", () => {
  const all = [...Object.keys(home), "light.gone", "light.hall", "x;y", 5];
  const ask = pastAsk({ from: 0, to: DAY, states: all, means: all, attributes: Object.fromEntries(all.map((id) => [id, ["a"]])) }, home);
  const fine = ["light.hall", "sensor.tv", "weather.home", "binary_sensor.door"];
  assert.deepEqual(ask.states, fine);
  assert.deepEqual(ask.means, fine);
  assert.deepEqual(Object.keys(ask.attributes), fine);
});

test("a past day is at most a day, even when the clocks change", () => {
  assert.ok(pastAsk({ from: 0, to: 25 * 3600000 }, home));
  for (const bad of [{ from: 0, to: 2 * DAY }, { from: DAY, to: 0 }, { from: "x", to: DAY }, {}, null]) assert.equal(pastAsk(bad, home), null);
  assert.deepEqual(pastAsk({ from: 0, to: DAY, states: "light.hall" }, home), { from: 0, to: DAY, states: [], means: [], attributes: {} });
});

test("history rows lose repeats and unasked attributes", () => {
  assert.deepEqual(pastRows([{ s: "on", lu: 1 }, { s: "on", lu: 2 }, { s: "off", lu: 3, lc: 3 }, { s: "bad" }]), [[1000, "on"], [3000, "off"]]);
  assert.deepEqual(pastRows([{ s: "rainy", a: { wind_speed: 3, x: 1 }, lu: 1 }, { s: "rainy", a: { wind_speed: 4 }, lu: 2 }], ["wind_speed"]),
    [[1000, "rainy", { wind_speed: 3 }], [2000, "rainy", { wind_speed: 4 }]]);
  assert.deepEqual(pastRows(undefined), []);
});

test("averages keep only real numbers", () => {
  assert.deepEqual(pastMeans([{ start: 5, mean: 1.5 }, { start: 6, mean: null }]), [[5, 1.5]]);
  assert.deepEqual(pastMeans(undefined), []);
});

test("priceOutlook: cheap until, cheap from, and the cheapest hour still to come", () => {
  const flat = (v) => Array(24).fill(v);
  const evening = flat(12); evening[17] = 16; evening[23] = 10;
  // Nothing below the average is left, but the price does fall: never say there is nothing cheaper
  const late = priceOutlook({ prices: evening, avg: 8, hour: 17.3 });
  assert.deepEqual([late.now, late.cheap, late.from, late.low], [16, false, null, { hour: 23, price: 10 }]);
  assert.equal(priceOutlook({ prices: flat(12), avg: 8, hour: 20 }).low, null);
  const dip = flat(12); dip[21] = 5;
  assert.equal(priceOutlook({ prices: dip, avg: 8, hour: 17 }).from, 21);
  assert.equal(priceOutlook({ prices: dip, avg: 8, hour: 21.5 }).until, 22);
  assert.equal(priceOutlook({ prices: flat(5), avg: 8, hour: 3 }).until, 24);
  // quarter-hours, no average chosen, and no prices at all
  const q = Array.from({ length: 96 }, (_, i) => i);
  assert.equal(priceOutlook({ prices: q, hour: 6.25 }).now, 25);
  assert.equal(priceOutlook({ prices: q, hour: 6.25 }).until, 12);
  assert.deepEqual(priceOutlook({ price: 7, avg: 8, hour: 5 }), { now: 7, avg: 8, cheap: true, until: null, from: null, low: null });
});

// Real rows of a dishwasher and a washer-dryer
const at = (d, h, m) => new Date(2026, 11, d, h, m).getTime();
const dish = [[at(28, 20, 46), "run"], [at(28, 21, 43), "unavailable"], [at(28, 21, 45), "run"], [at(28, 22, 17), "finished"], [at(28, 22, 18), "ready"], [at(28, 22, 58), "unavailable"], [at(28, 23, 0), "ready"]];
const wash = [[at(29, 16, 27), "initial"], [at(29, 16, 39), "power_off"], [at(29, 20, 53), "detecting"], [at(29, 20, 54), "running"], [at(29, 22, 18), "spinning"], [at(29, 22, 51), "drying"],
  [at(30, 0, 46), "end"], [at(30, 0, 46) + 30000, "cool_down"], [at(30, 4, 45), "end"], [at(30, 4, 46), "power_off"]];

test("a finished dishwasher is full until its door opens", () => {
  const done = at(28, 22, 17), door = [[at(28, 20, 46), "off"]];
  assert.equal(fullSince({ rows: dish, door }), done);
  assert.equal(fullSince({ rows: dish, door: [...door, [at(28, 22, 28), "on"], [at(28, 22, 40), "off"]] }), null);
  // opened before the end, or lost its connection: still full
  assert.equal(fullSince({ rows: dish, door: [[at(28, 20, 30), "on"], ...door, [at(28, 22, 58), "unavailable"], [at(28, 23, 0), "off"]] }), done);
  // found open once the connection is back, or open already when it finished
  assert.equal(fullSince({ rows: dish, door: [...door, [at(28, 22, 58), "unavailable"], [at(28, 23, 0), "on"]] }), null);
  assert.equal(fullSince({ rows: dish, door: [...door, [at(28, 22, 10), "on"]] }), null);
  // the next run has started; no door sensor; nothing known
  assert.equal(fullSince({ rows: [...dish, [at(28, 23, 5), "run"]], door }), null);
  assert.equal(fullSince({ rows: dish }), done);
  assert.equal(fullSince({ rows: [] }), null);
  assert.equal(fullSince({ rows: [[at(28, 1, 0), "finished"], [at(28, 1, 1), "ready"]] }), null);
});

test("a run that ended while Home Assistant was away counts, one stopped by hand does not", () => {
  assert.equal(fullSince({ rows: [[at(28, 20, 0), "run"], [at(28, 21, 0), "unavailable"], [at(28, 23, 0), "ready"]] }), at(28, 23, 0));
  assert.equal(fullSince({ rows: [[at(28, 20, 0), "run"], [at(28, 20, 5), "ready"]] }), null);
  assert.equal(fullSince({ rows: [[at(28, 20, 0), "run"], [at(28, 20, 5), "aborting"], [at(28, 20, 6), "unavailable"], [at(28, 20, 8), "ready"]] }), null);
  assert.equal(fullSince({ rows: [[at(28, 20, 0), "run"], [at(28, 20, 5), "pause"], [at(28, 20, 9), "run"], [at(28, 22, 0), "finished"]] }), at(28, 22, 0));
});

test("the washing machine: done when the clothes are, and ticked off by hand", () => {
  assert.equal(fullSince({ rows: wash }), at(30, 0, 46));
  assert.equal(fullSince({ rows: wash, emptied: at(29, 12, 0) }), at(30, 0, 46));
  // emptied while it was still turning the clothes: the second end changes nothing
  assert.equal(fullSince({ rows: wash, emptied: at(30, 1, 0) }), null);
  assert.equal(fullSince({ rows: [...wash, [at(30, 11, 0), "initial"]] }), at(30, 0, 46));
  assert.equal(fullSince({ rows: [...wash, [at(30, 11, 0), "running"]] }), null);
});

test("finishedWords names the day when it was not today", () => {
  const now = new Date(2026, 11, 30, 10, 0);
  assert.equal(finishedWords(at(30, 0, 28), now), "Finished 00:28");
  assert.equal(finishedWords(at(29, 22, 17), now), "Finished yesterday 22:17");
  assert.equal(finishedWords(at(28, 9, 5), now), "Finished Monday 09:05");
});

test("a camera's text helper: where, when and why, and nothing else gets through", () => {
  const pic = readPicture("koti/front.jpg|2026-12-30T11:10:05+02:00|motion");
  assert.deepEqual(pic, { path: "koti/front.jpg", at: Date.parse("2026-12-30T09:10:05Z"), motion: true });
  assert.equal(readPicture("koti/back.jpg|2026-12-30T11:10:05+02:00|taken").motion, false);
  for (const bad of ["", "unknown", null, "koti/front.jpg", "../secrets.jpg|2026-12-30T11:10:05+02:00|motion", "/etc/x.jpg|2026-12-30T11:10:05+02:00|motion",
    "koti/a b.jpg|2026-12-30T11:10:05+02:00|x", "koti/front.html|2026-12-30T11:10:05+02:00|x", "koti/front.jpg|soon|motion"]) assert.equal(readPicture(bad), null, bad);
});

test("picture words, and what pops up", () => {
  const now = new Date(2026, 11, 30, 11, 15), at = new Date(2026, 11, 30, 11, 10).getTime();
  assert.equal(pictureWords({ at, motion: true }, now), "Motion 11:10");
  assert.equal(pictureWords({ at: at - 86400000, motion: false }, now), "Taken yesterday 11:10");
  assert.equal(isNews({ at, motion: true }, 0, +now), true);
  assert.equal(isNews({ at, motion: true }, at, +now), false);
  assert.equal(isNews({ at, motion: false }, 0, +now), false);
  assert.equal(isNews({ at: at - 600000, motion: true }, 0, +now), false);
  assert.equal(isNews(null, 0, +now), false);
});
