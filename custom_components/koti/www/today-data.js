/* What the Today page says about the doors, the kids' next games and practices, and today's calendar, and
 * the day of history the House tab can replay. Pure functions, so they
 * can be tested without Home Assistant. */

/* A chosen door sensor's reading. A sensor that is missing or not reporting is "offline":
 * it must never pass for a shut door. null means no sensor was chosen. */
export function sensorState(entityId, state) {
  if (!entityId) return null;
  if (!state) return "offline";
  return state.state === "on" ? "open" : state.state === "off" ? "shut" : "offline";
}

export function doorState({ hasLock, lock, front, back, waiting = "" }) {
  const offline = [front === "offline" ? "Front door" : "", back === "offline" ? "Back door" : ""].filter(Boolean);
  let cls = "", icon = "lock", title = "Front door locked";
  if (!hasLock) {
    icon = "door";
    title = "Doors shut";
    if (front === "open" || back === "open") { cls = "alert"; title = "A door is open"; }
    else if (offline.length) { cls = "warn"; title = offline.length > 1 ? "Door sensors offline" : `${offline[0]} sensor offline`; }
  } else if (front === "open") { cls = "alert"; icon = "door"; title = "Front door open"; }
  else if (waiting) { cls = "warn"; title = waiting; }
  else if (lock === "unlocked" || lock === "open") { cls = "warn"; icon = "unlock"; title = "Front door unlocked"; }
  else if (lock === "jammed") { cls = "alert"; title = "Lock jammed"; }
  else if (lock === "locking" || lock === "unlocking") { cls = "warn"; title = lock === "locking" ? "Locking…" : "Unlocking…"; }
  else if (lock !== "locked") { cls = "warn"; title = "Lock offline"; }
  else if (back === "open") cls = "alert";
  else if (offline.length) cls = "warn";

  const parts = [];
  if (hasLock && front === "offline") parts.push("Front door sensor offline");
  if (hasLock || front === null) {
    if (back === "open") parts.push("Back door open");
    else if (back === "shut") parts.push("Back door shut");
    else if (back === "offline" && hasLock) parts.push("Back door sensor offline");
  }
  if (hasLock) {
    if (waiting) parts.push("Waiting for the lock");
    else if (lock === "locked") parts.push("Tap to unlock");
    else if (lock === "unlocked" || lock === "open") parts.push("Tap to lock");
  }

  const secure = (!hasLock || (lock === "locked" && !waiting)) && front !== "open" && back !== "open" && !offline.length;
  let headline = `${title}.`;
  if (secure) headline = "Home is secure.";
  else if (hasLock && lock === "locked" && !waiting && front !== "open") {
    if (back === "open") headline = "Back door open.";
    else headline = offline.length > 1 ? "Door sensors are offline." : `${offline[0]} sensor is offline.`;
  }
  return { cls, icon, title, parts, secure, headline };
}

/* What to say about today's price. prices: today's spot prices, evenly spread over the day; avg: the line
 * between cheap and not (the month's average); hour: the time now, in hours.
 * until: cheap from now until this hour. from: cheap again from this hour. low: when no hour below the
 * average is left, the cheapest one still to come, if it is clearly cheaper than now. */
export function priceOutlook({ prices = [], price = null, avg = null, hour = 0 }) {
  const step = prices.length ? 24 / prices.length : 1;
  const i = prices.length ? Math.min(prices.length - 1, Math.floor(hour / step)) : 0;
  const now = prices.length ? prices[i] : price;
  const line = avg ?? (prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null);
  const out = { now, avg: line, cheap: now !== null && line !== null && now < line, until: null, from: null, low: null };
  if (!prices.length || line === null) return out;
  let j = i;
  if (out.cheap) { while (j < prices.length && prices[j] < line) j++; out.until = j * step; return out; }
  while (j < prices.length && prices[j] >= line) j++;
  if (j < prices.length) { out.from = j * step; return out; }
  let best = i;
  for (let k = i + 1; k < prices.length; k++) if (prices[k] < prices[best]) best = k;
  if (prices[best] < now * 0.95) out.low = { hour: best * step, price: prices[best] };
  return out;
}

/* Times come from myclub as local wall-clock time ("2027-01-16T09:30:00"), the house's own. */
const at = (value) => { const t = new Date(value || "").getTime(); return Number.isFinite(t) ? t : null; };
export const endOf = (event) => { const start = at(event.start), end = at(event.end); return end !== null && end > start ? end : start + 3600000; };

/* Each child's next practice and next game, soonest first */
export function nextEvents(events, now = new Date()) {
  const next = new Map();
  (Array.isArray(events) ? events : [])
    .filter((e) => e && ["game", "practice"].includes(e.kind) && at(e.start) !== null && endOf(e) > now.getTime())
    .sort((a, b) => at(a.start) - at(b.start))
    .forEach((e) => { const key = `${e.kind}|${e.member}`; if (!next.has(key)) next.set(key, e); });
  return [...next.values()];
}

export function gameDay(start, now = new Date(), lang = "en") {
  const d = new Date(start);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 86400000);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const label = diff === 0 ? "Today" : diff === 1 ? "Tomorrow"
    : d.toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short" });
  return `${label} ${time}`;
}

/* Today's entries from the chosen calendars, as Home Assistant's calendar API gives them:
 * a list of events per calendar. What the myclub app wrote carries a [myclub:...] mark and is
 * left out, because games have their own card and tab. */
const midnight = (d, days = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const clock = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
/* "2027-01-11" on its own would be read as UTC; an all-day entry means the house's own day */
const dayOf = (value) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};

export function todayEvents(lists, now = new Date()) {
  const from = midnight(now), to = midnight(now, 1);
  const seen = new Set(), out = [];
  (Array.isArray(lists) ? lists : []).flat().forEach((e) => {
    if (!e || String(e.description || "").includes("[myclub:")) return;
    const wholeDays = !!(e.start && e.start.date);
    const start = wholeDays ? dayOf(e.start.date) : new Date(at(e.start && e.start.dateTime) ?? NaN);
    if (!start || Number.isNaN(start.getTime())) return;
    let end = wholeDays ? dayOf(e.end && e.end.date) : new Date(at(e.end && e.end.dateTime) ?? NaN);
    if (!end || Number.isNaN(end.getTime()) || end < start) end = wholeDays ? midnight(start, 1) : start;
    // An entry with no length still belongs to the day it starts on
    if (start >= to || (end <= from && start < from)) return;
    const allDay = wholeDays || (start <= from && end >= to);
    const title = String(e.summary || "").trim() || "Busy";
    const key = `${title.toLowerCase()}|${start.getTime()}|${end.getTime()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      title, allDay, where: String(e.location || "").trim(), at: Math.max(start.getTime(), from.getTime()),
      time: allDay ? "All day" : start < from ? `Until ${clock(end)}` : clock(start),
      done: !allDay && end <= now,
    });
  });
  return out.sort((a, b) => b.allDay - a.allDay || a.at - b.at || a.title.localeCompare(b.title));
}

/* A day for the House tab to replay. The house page names what it wants: plain states, a few
 * attributes of some, and 5-minute averages for busy meters. null means the question is not one Koti answers.
 * Who moved where is left out on purpose, whatever the page asks for. */
const MOVEMENT = ["motion", "occupancy", "presence", "moving"];
const MAX_IDS = 100, MAX_SPAN = 26 * 3600000;  // a day has 25 hours when the clocks change

export function pastAsk(msg, states = {}) {
  const from = Number(msg && msg.from), to = Number(msg && msg.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > MAX_SPAN) return null;
  const attrs = msg.attributes && typeof msg.attributes === "object" ? msg.attributes : {};
  const ok = (id) => {
    if (typeof id !== "string" || !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(id) || /^(person|camera|image)\./.test(id)) return false;
    const now = states[id];
    return !!now && !MOVEMENT.includes((now.attributes || {}).device_class);
  };
  const list = (ids) => [...new Set(Array.isArray(ids) ? ids : [])].filter(ok).slice(0, MAX_IDS);
  return {
    from, to, states: list(msg.states), means: list(msg.means),
    attributes: Object.fromEntries(list(Object.keys(attrs)).map((id) => [id, (Array.isArray(attrs[id]) ? attrs[id] : []).map(String)])),
  };
}

/* Home Assistant's history rows as [time, state] or [time, state, chosen attributes], without repeats */
export function pastRows(rows, names = []) {
  const out = [];
  let was = "";
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    const t = r.lu !== undefined ? r.lu * 1000 : Date.parse(r.last_updated || r.last_changed);
    if (!Number.isFinite(t)) return;
    const row = [t, String(r.s ?? r.state)];
    if (names.length) { const a = r.a || r.attributes || {}; row.push(Object.fromEntries(names.filter((n) => a[n] !== undefined).map((n) => [n, a[n]]))); }
    const now = JSON.stringify(row.slice(1));
    if (now !== was) out.push(row);
    was = now;
  });
  return out;
}

/* 5-minute averages as [time, value], each at the start of its 5 minutes */
export function pastMeans(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((r) => [typeof r.start === "number" ? r.start : Date.parse(r.start), r.mean])
    .filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v));
}

/* ---------- a finished dishwasher or washing machine that is still full ---------- */
const RUNNING = ["run", "running", "detecting", "soaking", "prewash", "rinsing", "spinning", "drying", "steam_softening", "refreshing"];
const FINISHED = ["finished", "end", "complete", "completed"];
const MISSING = ["unavailable", "unknown", "None", ""];

/* When the load that is still inside was done, in ms, or null. `rows` are [time, state] of the machine, `door`
 * those of its door (null without a sensor), `emptied` when someone last said it was emptied.
 * Only a run that was seen counts, and only its first end: a dryer keeps turning the clothes for
 * hours and then ends once more. A run that was stopped by hand is not a load to empty. */
export function fullSince({ rows = [], door = null, emptied = null }) {
  let ran = false, lost = false, done = null;
  for (const [t, state] of rows) {
    if (MISSING.includes(state)) { lost = true; continue; }
    if (RUNNING.includes(state)) { ran = true; done = null; }
    else if (FINISHED.includes(state) || (ran && lost && ["ready", "power_off", "off", "inactive"].includes(state))) { if (ran) done = t; ran = false; }
    else if (ran && ["ready", "power_off", "off", "inactive", "aborting"].includes(state)) ran = false;
    lost = false;
  }
  if (done === null || (emptied !== null && emptied >= done)) return null;
  const known = (door || []).filter((r) => !MISSING.includes(r[1]));
  const then = known.filter((r) => r[0] <= done).pop();
  return (then && then[1] === "on") || known.some((r) => r[0] > done && r[1] === "on") ? null : done;
}

/* "Finished 00:28", "Finished yesterday 22:17", "Finished Monday 14:05" */
export function finishedWords(ms, now = new Date(), lang = "en") {
  const d = new Date(ms), days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  const day = days <= 0 ? "" : days === 1 ? "yesterday " : `${d.toLocaleDateString(lang, { weekday: "long" })} `;
  return `Finished ${day}${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/* ---------- pictures from the cameras ---------- */
/* A camera's newest picture, as its text helper tells it: "koti/front.jpg|2026-12-30T11:10:05+02:00|motion".
 * Null when there is none yet, or when it isn't a plain picture name in the media folder. */
export function readPicture(state) {
  const [path, when, why] = String(state ?? "").split("|"), at = Date.parse(when);
  if (!/^[a-z0-9_-]+(\/[a-z0-9_-]+)*\.jpg$/i.test(path) || !Number.isFinite(at)) return null;
  return { path, at, motion: why === "motion" };
}

/* "Motion 11:10", "Taken yesterday 22:17" */
export const pictureWords = (pic, now = new Date(), lang = "en") => finishedWords(pic.at, now, lang).replace("Finished", pic.motion ? "Motion" : "Taken");

/* Whether to put a picture in front of whoever is looking at Koti: motion, in the last ten minutes, not put away */
export const isNews = (pic, away, now = Date.now()) => !!pic && pic.motion && pic.at !== away && now - pic.at < 600000 && pic.at - now < 60000;
