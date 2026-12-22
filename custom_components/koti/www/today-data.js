/* What the Today page says about the doors the kids' next games and practices, and today's calendar. Pure functions, so they
 * can be tested without Home Assistant. */

/* A chosen door sensor's reading. A sensor that is missing or not reporting is "offline":
 * it must never pass for a shut door. null means no sensor was chosen. */
export function sensorState(entityId, state) {
  if (!entityId) return null;
  if (!state) return "offline";
  return state.state === "on" ? "open" : state.state === "off" ? "shut" : "offline";
}

export function doorState({ hasLock, lock, front, back, waiting = "", armed = false }) {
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
    else if (lock === "locked") parts.push(armed ? "Tap again to unlock" : "Tap twice to unlock");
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
