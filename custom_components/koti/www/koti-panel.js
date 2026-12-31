/* Koti - one page for the things you check every day at home.
 *
 * A front-end panel inside Home Assistant's own page, with the normal login. It reads only
 * the entities listed in the panel config (see panel.py) and can only lock and unlock the
 * chosen lock, run the chosen unlock script, and turn the chosen car heater and
 * car charger on or off.
 * The Heating and Car tabs show the Thermo and Eberspächer pages themselves, loaded from
 * Home Assistant's own list of panels, so those keep their own limits. Dinner and sous vide
 * come from the sensors the Ruoka app publishes; the cooker is shown, never switched here.
 * The House tab shows your own 3D house file in a sealed frame (see house.py): the file can ask
 * one question about your home's states and draw the answer. It can ask this page to switch the
 * lights chosen in the options and the car charger, for one past day of states to replay, to lock the door, and to unlock it or start the car heater, which
 * always wait for a tap on this page's own question first.
 * The look comes from home.css, which the other apps share. */

/* The shared look and this page's data code, loaded with this file's own ?v= suffix so a new version
 * reaches phones. Never wait for them at the top of this file: Home Assistant opens the page as soon
 * as the file has loaded, and a page that is not registered by then stays blank. */
const local = (file, n) => new URL(`./${file}${new URL(import.meta.url).search || "?v="}${n ? `&try=${n}` : ""}`, import.meta.url);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const waiting = new Set();
let HOME_CSS = "", doorState, sensorState, nextEvents, gameDay, todayEvents, pastAsk, pastRows, pastMeans, priceOutlook, fullSince, finishedWords, readPicture, pictureWords, isNews;
// Home Assistant's flag for a media player that can search its library
const SEARCH_MEDIA = 4194304;
const wait = (page, text = "Loading…") => {
  const note = document.createElement("p");
  note.setAttribute("role", "status");
  note.style.cssText = "margin:0;padding:40vh 24px 0;text-align:center;font:16px -apple-system,system-ui,sans-serif;color:var(--secondary-text-color,#777)";
  note.textContent = text;
  page.shadowRoot.replaceChildren(note);
};
(async () => {
  for (let n = 0; !HOME_CSS; n++) {
    try {
      const [css, data] = await Promise.race([
        Promise.all([fetch(local("home.css", n)), import(local("today-data.js", n))]),
        pause(10000).then(() => { throw new Error("timeout"); }),
      ]);
      if (!css.ok) throw new Error(`home.css: ${css.status}`);
      const text = await css.text();
      ({ doorState, sensorState, nextEvents, gameDay, todayEvents, pastAsk, pastRows, pastMeans, priceOutlook, fullSince, finishedWords, readPicture, pictureWords, isNews } = data);
      HOME_CSS = text;
    } catch (_) {  // a phone waking up often has no connection for a moment
      if (n > 1) waiting.forEach((page) => wait(page, "No connection to Home Assistant. Trying again…"));
      await pause(Math.min(500 * 2 ** n, 8000));
    }
  }
  waiting.forEach((page) => { page.shadowRoot.replaceChildren(); if (page._hass) page.hass = page._hass; });
  waiting.clear();
})();

const CSS = `
/* A quiet background: here colour means something (door, price, a reply that is missing), and small text stays readable */
:host { --k-orb: .11; --k-warn-ink: #8a4a04; --k-tab: #b03a14; --k-name: #5a3cc8; }
:host([dark]) { --k-orb: .2; --k-warn-ink: #ffc46b; --k-tab: #ff8a57; --k-name: #b9a8fa; }
* { box-sizing: border-box; min-width: 0; }
.bar, .page, .embed { position: relative; z-index: 1; }
button { font: inherit; color: inherit; cursor: pointer; }
.bar { position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 12px; padding: 10px 16px; }
/* The blur sits on its own layer: on the bar itself it would trap the phone's fixed tab bar */
.bar::before { content: ""; position: absolute; inset: 0; z-index: -1; background: color-mix(in srgb, var(--k-bg) 40%, transparent);
  backdrop-filter: blur(24px) saturate(180%); -webkit-backdrop-filter: blur(24px) saturate(180%); border-bottom: 1px solid var(--k-edge); }
.menu { display: none; width: 44px; height: 44px; border: 0; border-radius: 22px; background: var(--k-soft); }
:host([narrow]) .menu { display: grid; place-items: center; }
.brand { font-weight: 700; font-size: 18px; }
.tabs { margin-left: auto; display: flex; background: var(--k-soft); border-radius: 12px; padding: 3px; gap: 2px; }
.tabs button { border: 0; background: none; border-radius: 9px; padding: 7px 14px; font-size: 14px; font-weight: 600; color: var(--k-muted); min-height: 40px;
  display: flex; align-items: center; gap: 7px; }
.tabs button[aria-pressed="true"] { background: var(--k-card); color: var(--k-ink); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
.page { max-width: 1240px; margin: 0 auto; padding: 16px 16px calc(28px + env(safe-area-inset-bottom) + var(--k-nav, 0px));
  display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
.hero { display: flex; flex-direction: column; gap: 10px; }
.hero .wx { text-align: left; }
.hero .wx b { display: inline; margin-right: 5px; }
.date { font-size: 14px; color: var(--k-muted); }
h1 { margin: 2px 0 0; font-size: clamp(28px, 4vw, 44px); line-height: 1.06; letter-spacing: -0.025em; font-weight: 700; }
.wx { display: flex; gap: 20px; text-align: right; }
.wx b { display: block; font-size: clamp(22px, 3vw, 30px); font-weight: 650; font-variant-numeric: tabular-nums; }
.wx span { font-size: 13px; color: var(--k-muted); }
.card { background: var(--k-card); border-radius: 24px; padding: 16px; border: 1px solid var(--k-line); }
.door { width: 100%; border: 0; text-align: left; display: flex; align-items: center; gap: 14px;
  padding: 16px 18px; border-radius: 24px; background: var(--k-green-bg); min-height: 84px; }
.door.warn { background: var(--k-warn-bg); }
.door.alert { background: var(--k-red-bg); }
.door .ic { width: 52px; height: 52px; border-radius: 26px; background: var(--k-green); display: grid; place-items: center; flex: none; }
.door.warn .ic { background: var(--k-warn); }
.door.alert .ic { background: var(--k-red); }
.door .t { font-size: 17px; font-weight: 650; }
.door .s { font-size: 13px; color: var(--k-green-ink); }
.door.warn .s, .door.alert .s { color: var(--k-ink); opacity: .8; }
.door .bat { flex: none; margin-left: auto; font-size: 13px; color: var(--k-ink); opacity: .8; white-space: nowrap; }
.full { display: grid; gap: 4px; padding: 8px 16px; }
.full > div { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; }
.full > div + div { border-top: 1px solid var(--k-line); padding-top: 4px; }
.full .h, .full .sub { display: block; }
.full .act { margin: 0; flex: none; background: var(--k-soft); color: var(--k-ink); }
.cams { display: flex; flex-direction: column; gap: 10px; }
.cams .row { align-items: center; }
.cams .act { margin: 0; background: var(--k-soft); color: var(--k-ink); }
.cams .act:disabled { opacity: .6; cursor: default; }
.shots { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.shot { display: block; border: 0; background: none; padding: 0; text-align: left; width: 100%; }
.shot .pic, .shot .none { display: grid; place-items: center; aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; background: var(--k-soft); font-size: 13px; color: var(--k-muted); text-align: center; }
.pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.shot b { display: block; margin-top: 6px; font-size: 14px; font-weight: 600; }
/* Somebody at the door: on any tab, until it is put away or ten minutes old */
.news { position: fixed; z-index: 7; top: calc(76px + env(safe-area-inset-top)); right: 12px; display: flex; align-items: center; gap: 4px; padding: 8px; border-radius: 18px;
  background: var(--k-card); color: var(--k-ink); border: 1px solid var(--k-line); box-shadow: 0 10px 40px rgba(0,0,0,.35); }
.news .see { display: flex; align-items: center; gap: 12px; border: 0; background: none; padding: 0; text-align: left; }
.news .pic { width: 128px; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; background: var(--k-soft); flex: none; }
.news b { display: block; font-size: 15px; font-weight: 650; line-height: 1.2; }
@media (max-width: 500px) { .news { left: 12px; } .news .see { flex: 1; min-width: 0; } .news .pic { width: 104px; } }
.news .away { flex: none; width: 44px; height: 44px; border: 0; background: none; font-size: 22px; line-height: 1; color: var(--k-muted); }
dialog { border: 0; padding: 0; margin: auto; width: min(1100px, 100vw - 24px); max-width: none; border-radius: 20px; background: var(--k-card); color: var(--k-ink); overflow: hidden; }
dialog::backdrop { background: rgba(0,0,0,.72); }
dialog img { width: 100%; max-height: calc(100dvh - 110px); object-fit: contain; display: block; background: #000; }
dialog div { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px 10px 18px; }
dialog .act { margin: 0; background: var(--k-soft); color: var(--k-ink); }
.chart { display: flex; flex-direction: column; gap: 8px; }
.row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.h { font-size: 16px; font-weight: 650; }
.sub { font-size: 13px; color: var(--k-muted); }
.plot { position: relative; height: 170px; }
.plot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.plot text { font: 12px -apple-system, Inter, sans-serif; paint-order: stroke; stroke: var(--k-card); stroke-width: 4px; }
.legend { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: var(--k-muted); }
.legend i { display: inline-block; width: 9px; height: 9px; border-radius: 5px; margin-right: 5px; vertical-align: 0; }
.mini { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.stat { display: flex; flex-direction: column; gap: 6px; }
.stat .big { font-size: 30px; font-weight: 650; line-height: 1; font-variant-numeric: tabular-nums; }
.stat .line { font-size: 13px; color: var(--k-muted); }
.ring { width: 64px; height: 64px; border-radius: 50%; display: grid; place-items: center; flex: none; }
.ring > div { width: 50px; height: 50px; border-radius: 50%; background: var(--k-card); display: grid; place-items: center; font-weight: 650; font-size: 15px; }
.act { margin-top: auto; min-height: 44px; border: 0; border-radius: 22px; font-weight: 600; font-size: 14px; padding: 0 14px; }
.act.heat { background: var(--k-heat); color: #fff; }
.act.stop { background: var(--k-heat-bg); color: var(--k-heat); }
.act.soft { background: var(--k-cheap); color: var(--k-green-ink); }
/* What the price does next: a line to read, not a button */
.tip { margin-top: auto; padding-top: 8px; border-top: 1px solid var(--k-line); font-size: 14px; font-weight: 600; }
.tip.cheap { color: var(--k-green-ink); }
/* Nothing to report takes one line */
.quiet { align-self: start; display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 52px; padding: 8px 16px; text-align: left; }
.quiet .sub { text-align: right; }
.quiet .names { display: flex; gap: 6px; flex: none; }
.quiet .names button { width: 44px; height: 44px; padding: 0; border: 0; background: none; display: grid; place-items: center; }
.school { display: flex; flex-direction: column; gap: 10px; }
.kids { display: grid; grid-template-columns: repeat(auto-fit, minmax(14em, 1fr)); gap: 8px; }
.kid { display: flex; gap: 10px; align-items: center; border: 0; background: var(--k-soft); border-radius: 16px; padding: 10px 12px; text-align: left; min-height: 52px; }
.av { width: 32px; height: 32px; border-radius: 16px; display: grid; place-items: center; font-size: 13px; font-weight: 700; flex: none;
  background: color-mix(in srgb, var(--k-school) 22%, var(--k-card)); color: var(--k-name); }
.kid .n { font-size: 14px; font-weight: 600; }
.kid .l { font-size: 13px; color: var(--k-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.kid .st { margin-left: auto; font-size: 13px; white-space: nowrap; font-weight: 600; }
.ok { color: var(--k-green-ink); } .warn-t { color: var(--k-warn-ink); }
.people { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 4px 18px; align-content: start; }
.people .sub { grid-column: 1 / -1; }
.person { display: flex; gap: 10px; align-items: center; border: 0; background: none; padding: 4px 0; text-align: left; width: 100%; }
.person img, .person .av { width: 36px; height: 36px; border-radius: 18px; object-fit: cover; }
.person .w { margin-left: auto; font-size: 13px; color: var(--k-muted); }
.tap { cursor: pointer; }
.food { display: flex; flex-direction: column; gap: 8px; border: 1px solid var(--k-line); text-align: left; width: 100%; }
.dish { font-size: 19px; font-weight: 650; line-height: 1.25; }
.days { display: grid; gap: 6px; margin-top: 4px; }
.day { display: grid; grid-template-columns: 5.5em minmax(0, 1fr); gap: 8px; font-size: 13px; border: 0; background: none; padding: 6px 0; text-align: left; width: 100%; min-height: 44px; align-items: center; }
.dishbtn { display: flex; flex-direction: column; gap: 4px; border: 0; background: none; padding: 0; text-align: left; width: 100%; }
.day span:first-child { color: var(--k-muted); white-space: nowrap; }
.day span:last-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sv { border: 1px solid var(--k-line); text-align: left; width: 100%; }
.meter { height: 8px; border-radius: 4px; background: var(--k-soft); overflow: hidden; }
.meter > div { height: 100%; background: var(--k-green); }
.frame { width: 100%; height: calc(100vh - 65px - var(--k-nav, 0px)); height: calc(100dvh - 65px - var(--k-nav, 0px) - var(--k-nav-safe, 0px)); border: 0; display: block; background: var(--k-bg); }
.sure { position: fixed; left: 12px; right: 12px; bottom: calc(16px + env(safe-area-inset-bottom) + var(--k-nav, 0px)); z-index: 8; max-width: 420px; margin: 0 auto;
  padding: 16px; border-radius: 22px; background: var(--k-card); color: var(--k-ink); border: 1px solid var(--k-line); box-shadow: 0 10px 40px rgba(0,0,0,.35); }
.sure b { display: block; font-size: 17px; margin-bottom: 12px; }
.sure div { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.sure .act { margin: 0; min-height: 48px; }
.sure .no { background: var(--k-soft); color: var(--k-ink); }
.pick { display: flex; flex-direction: column; gap: 14px; align-items: center; }
.pick .act { min-width: 220px; min-height: 48px; }
.embed { min-height: calc(100vh - 65px); padding-bottom: calc(var(--k-nav, 0px) + var(--k-nav-safe, 0px)); }
.games { display: flex; flex-direction: column; gap: 8px; }
.game { display: flex; gap: 10px; align-items: center; border: 0; background: none; padding: 4px 0; min-height: 44px; text-align: left; width: 100%; }
.game .g { flex: 1; } .game .g b { display: block; font-size: 15px; font-weight: 600; }
.game .g span { display: block; font-size: 13px; color: var(--k-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.game .tag { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; font-size: 12px; font-weight: 600; white-space: nowrap; }
.game .tag i { font-style: normal; border-radius: 9px; padding: 2px 9px; border: 1px solid transparent; }
.game .tag .match { background: var(--k-heat); color: #fff; }
.game .tag .training { border-color: var(--k-muted); color: var(--k-ink); }
.agenda { display: flex; flex-direction: column; gap: 4px; }
.agenda ul { list-style: none; margin: 0; padding: 0; }
.agenda li { display: grid; grid-template-columns: 5.5em minmax(0, 1fr); gap: 8px; padding: 7px 0; align-items: baseline; }
.agenda .when { font-size: 14px; color: var(--k-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.agenda b { display: block; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.agenda .where { display: block; font-size: 13px; color: var(--k-muted); overflow-wrap: anywhere; }
.agenda .done b { font-weight: 500; color: var(--k-muted); }
.agenda .next { margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--k-line); }
.agenda .note { font-size: 14px; color: var(--k-muted); padding: 6px 0; }
.empty { max-width: 520px; margin: 48px auto; padding: 0 16px; text-align: center; color: var(--k-muted); }
.empty b { display: block; color: var(--k-ink); font-size: 20px; margin-bottom: 6px; }
.hide { display: none !important; }
/* The House tab on a phone: the picture fills the screen, under the tabs, and brings its own pull-up panel */
:host([full]) .bar::before, :host([full]) .menu, :host([full]) .brand { display: none; }
:host([full]) .bar { position: static; padding: 0; }
:host([full]) .embed[data-slot="house"] { padding: 0; min-height: 0; }
:host([full]) .frame { height: 100vh; height: 100dvh; }
:host([full]) .k-toast { bottom: calc(120px + env(safe-area-inset-bottom) + var(--k-nav, 0px)); }
.card, .door, .kid, .stat, .food, .sv, .tabs, .menu {
  background: linear-gradient(160deg, var(--k-glass-hi), transparent 60%), var(--k-glass);
  -webkit-backdrop-filter: blur(24px) saturate(180%); backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid var(--k-edge);
  box-shadow: var(--k-glass-shadow), inset 0 1.5px 1px var(--k-spec), inset 0 -1px 2px rgba(255,255,255,.08); }
@media (prefers-reduced-transparency: reduce) {
  .card, .door, .kid, .stat, .food, .sv, .tabs, .menu { background: var(--k-card); -webkit-backdrop-filter: none; backdrop-filter: none; }
}

.door { background: linear-gradient(160deg, var(--k-glass-hi), transparent 60%), color-mix(in srgb, var(--k-green) 26%, var(--k-glass)); }
.door.warn { background: linear-gradient(160deg, var(--k-glass-hi), transparent 60%), color-mix(in srgb, var(--k-warn) 26%, var(--k-glass)); }
.door.alert { background: linear-gradient(160deg, var(--k-glass-hi), transparent 60%), color-mix(in srgb, var(--k-red) 26%, var(--k-glass)); }
.kid { background: color-mix(in srgb, var(--k-card) 35%, transparent); box-shadow: inset 0 1px 1px var(--k-spec); -webkit-backdrop-filter: none; backdrop-filter: none; }
.tabs { padding: 3px; border-radius: 14px; }
.tabs button[aria-pressed="true"] { background: var(--k-glass-hi); background-color: color-mix(in srgb, var(--k-card) 70%, transparent); box-shadow: 0 2px 8px rgba(0,0,0,.14), inset 0 1px 1px var(--k-spec); }
.act { box-shadow: inset 0 1px 1px rgba(255,255,255,.35); }
@media (max-width: 999px) { .people .w { margin-left: 0; } }
/* A tablet held upright: two columns */
@media (min-width: 700px) and (max-width: 999px) {
  .page { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-flow: dense; }
  .hero, .door, .full, .cams, .mini, .chart, .school { grid-column: 1 / -1; }
  .hero { flex-direction: row; justify-content: space-between; align-items: flex-end; }
}
@media (min-width: 1000px) {
  .hero { grid-area: hero; } .door { grid-area: door; } .chart { grid-area: chart; } .mini { grid-area: mini; } .school { grid-area: school; }
  .people { grid-area: people; } .food { grid-area: food; } .games { grid-area: games; } .agenda { grid-area: today; } .full { grid-area: full; } .cams { grid-area: cams; }
  .page.has-full { --k-full: "full full full"; } .page.has-cams { --k-cams: "cams cams cams"; }
  .full { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 32px; }
  .full > div + div { border-top: 0; padding-top: 0; }
  .page { grid-template-columns: 300px minmax(0, 1fr) 320px; padding: 28px 32px 40px; gap: 18px;
    grid-template-areas: "hero hero hero" var(--k-full,) "door chart mini" "people chart mini" var(--k-cams,) "food today games" "school school school"; }
  .page.no-today { grid-template-areas: "hero hero hero" var(--k-full,) "door chart mini" "people chart mini" var(--k-cams,) "food games games" "school school school"; }
  .page.no-games { grid-template-areas: "hero hero hero" var(--k-full,) "door chart mini" "people chart mini" var(--k-cams,) "food today today" "school school school"; }
  .mini { grid-template-columns: minmax(0, 1fr); align-content: start; }
  .plot { height: 280px; }
  .door { flex-direction: column; align-items: flex-start; padding: 22px; }
  .door .bat { margin-left: 0; }
  .hero { flex-direction: row; justify-content: space-between; align-items: flex-end; }
  .hero .wx { text-align: right; }
  .hero .wx b { display: block; margin: 0; }
}
/* Phone: the tabs move to the bottom, within reach of a thumb */
:host([narrow]) { --k-nav: 68px; --k-nav-safe: env(safe-area-inset-bottom, 0px); }
:host([narrow]) .tabs { position: fixed; left: 8px; right: 8px; bottom: calc(6px + env(safe-area-inset-bottom)); z-index: 4;
  margin: 0; padding: 4px; gap: 0; border-radius: 22px;
  background: linear-gradient(160deg, var(--k-glass-hi), transparent 60%), color-mix(in srgb, var(--k-bg) 78%, transparent); }
:host([narrow]) .tabs button { flex: 1 1 0; flex-direction: column; justify-content: center; gap: 2px; min-height: 52px; padding: 4px 0;
  border-radius: 18px; font-size: 12px; letter-spacing: -0.02em; }
:host([narrow]) .tabs button[aria-pressed="true"] { color: var(--k-tab); }
@media (max-width: 420px) { .wx { gap: 12px; } }
`;

const ICON = {
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="14.5" cy="12" r="1"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  today: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10v9h12v-9"/>',
  house: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
  power: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  heating: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/><path d="M12 9v8"/>',
  car: '<path d="M4 16v-3l2-5a2 2 0 0 1 2-1h8a2 2 0 0 1 2 1l2 5v3z"/><path d="M4 13h16"/><circle cx="7.5" cy="17" r="1.6"/><circle cx="16.5" cy="17" r="1.6"/>',
  food: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9"/><path d="M17 21v-7h-2V7c0-2 1-4 2-4z"/>',
  games: '<circle cx="12" cy="12" r="9"/><path d="m12 8 3.8 2.8-1.4 4.4H9.6l-1.4-4.4zM12 8V3.2M15.8 10.8l4.6-1.5M14.4 15.2l2.8 3.9M9.6 15.2l-2.8 3.9M8.2 10.8 3.6 9.3"/>',
};
const svg = (name, color = "currentColor", size = 24) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (h) => `${pad(Math.floor(h) % 24)}:${pad(Math.round((h % 1) * 60) % 60)}`;
const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const hourOf = (d) => (d - dayStart()) / 3600000;
const TABS = { today: "Today", house: "House", power: "Power", heating: "Heating", car: "Car", food: "Food", games: "Games" };
const REPLY = { yes: ["Going", "ok"], no: ["Not going", ""], maybe: ["Maybe", "warn-t"], no_response: ["Needs reply", "warn-t"] };
const BAD = new Set(["unavailable", "unknown", "", undefined, null]);

class KotiPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    if (!HOME_CSS) { waiting.add(this); wait(this); }
    this._cfg = {};
    this._tab = "today";
    this._fresh = true;  // just opened: the House tab comes first
    this._sig = "";
    this._runs = [];
    this._school = null;
    this._pics = {};     // front, back -> { sig, pic, img }, the newest picture of each camera
    this._putAway = 0;   // the time of the picture that was put away
    this._machines = {}; // entity -> [time, state] rows of the last days, once read
    this._loaded = { machines: 0, hist: 0, cal: 0, games: 0, agenda: 0 };
    this._agenda = null; // { day, lists, failed }, once read
    this._games = [];
    this._slots = {};   // tab -> its page, kept once opened
    this._scrollY = {};
    this._embeds = {};
    this._panels = null;
  }

  set panel(p) { this._cfg = (p && p.config) || {}; this._sig = ""; this._render(); }
  set narrow(n) {
    this._narrow = !!n;
    this.toggleAttribute("narrow", this._narrow);
    this._houseFull();
    Object.values(this._embeds).forEach((el) => { if (el && el.tagName) el.narrow = this._narrow; });
  }
  set hass(h) {
    this._hass = h;
    this._refreshIfOld();
    this.toggleAttribute("dark", !!(h && h.themes && h.themes.darkMode));
    Object.values(this._embeds).forEach((el) => { if (el && el.tagName) el.hass = h; });
    if (this._power && this._tab === "power") this._power.view.update();
    this._tellCharger();
    this._tellRobot();
    this._tellMedia();
    this._noteMachines();
    if (!HOME_CSS) return;  // set again when the look has loaded
    this._render();
    this._load();
    this._loadPics();
  }

  /* A phone can keep an old copy of this page running long after Koti was updated. When Home
   * Assistant offers another version than the one running, load the page again, once per version. */
  _refreshIfOld() {
    const mine = Object.values((this._hass && this._hass.panels) || {}).find((p) => p && p.config && p.config._panel_custom && p.config._panel_custom.name === "koti-panel");
    if (!mine) return;
    const offered = new URL(mine.config._panel_custom.module_url, location.href).searchParams.get("v");
    const running = new URL(import.meta.url).searchParams.get("v");
    if (!offered || !running || offered === running) return;
    try {
      if (sessionStorage.getItem("koti-reloaded") === offered) return;
      sessionStorage.setItem("koti-reloaded", offered);
    } catch (_) { return; }
    location.reload();
  }

  connectedCallback() {
    this._onSize = () => this._houseFull();
    window.addEventListener("resize", this._onSize);
    this._tick = setInterval(() => { this._sig = ""; this._render(); if (HOME_CSS && this._hass) this._loadPics(); }, 60000);
  }
  disconnectedCallback() {
    clearInterval(this._tick);
    window.removeEventListener("resize", this._onSize);
    clearInterval(this._foodTimer);
    // Home Assistant may show this page again later; the Food page is then opened afresh
    if (this._slots.food) this._slots.food.replaceChildren();
    this._food = null;
    if (this._tab === "food") this._tab = "today";
    if (this._sureDone) this._sureDone(false);
    if (this._ro) this._ro.disconnect();
    this._closeHouse();
    if (this._tab === "house") this._tab = "today";
    if (this._power) { this._power.view.destroy(); this._power.box.remove(); this._power = null; }
    if (this._tab === "power") this._tab = "today";
    this._fresh = this._tab === "today";
  }

  /* ---------- reading states ---------- */
  _st(id) { return id && this._hass ? this._hass.states[id] : undefined; }
  _val(id) { const s = this._st(id); return s && !BAD.has(s.state) ? s.state : null; }
  _num(id) { const v = parseFloat(this._val(id)); return Number.isFinite(v) ? v : null; }
  _unit(id) { const s = this._st(id); return (s && s.attributes.unit_of_measurement) || ""; }
  _fmt(v, d = 1) { return v === null ? "–" : v.toLocaleString(this._lang(), { maximumFractionDigits: d, minimumFractionDigits: d }); }
  _lang() { return (this._hass && this._hass.locale && this._hass.locale.language) || "en"; }

  _ids() {
    const c = this._cfg;
    const ids = ["lock", "front_door", "back_door", "lock_battery", "outdoor", "indoor", "price", "price_average",
      "price_paid", "price_month", "energy_month", "cost_last_month", "car_battery", "car_fuel", "car_range", "car_cost",
      "heater", "heater_status", "charger", "charger_power"].map((k) => c[k]).filter(Boolean);
    (c.people || []).forEach((p) => ids.push(p));
    (c.school || []).forEach((k) => ids.push(k.summary, k.schedule));
    ["dinner", "sous_vide", "sv_water", "sv_core", "sv_progress", "sv_remaining", "dishwasher", "dishwasher_door", "washer", "washer_emptied", "camera_script", "front_picture", "back_picture"].forEach((k) => c[k] && ids.push(c[k]));
    return ids;
  }

  _prices() {
    const s = this._st(this._cfg.price);
    if (!s) return [];
    let a = s.attributes.today || s.attributes.raw_today || [];
    if (!Array.isArray(a)) return [];
    a = a.map((x) => (typeof x === "object" && x ? parseFloat(x.value ?? x.price) : parseFloat(x)));
    return a.every(Number.isFinite) ? a : [];
  }

  /* Whether another app's page is there to show. Home Assistant lists its pages in hass.panels. */
  _hasPanel(tab) { const path = (this._cfg.tabs || {})[tab], all = this._hass && this._hass.panels; return !!(path && all && all[path]); }

  /* ---------- loading history and calendars ---------- */
  async _load() {
    const h = this._hass;
    if (!h || this._tab !== "today") return;
    const now = Date.now();
    this._loadMachines(now);
    if (this._cfg.heater && now - this._loaded.hist > 300000) {
      this._loaded.hist = now;
      try {
        const res = await h.callWS({
          type: "history/history_during_period", start_time: dayStart().toISOString(),
          end_time: new Date().toISOString(), entity_ids: [this._cfg.heater],
          minimal_response: true, no_attributes: true, significant_changes_only: false,
        });
        const rows = res[this._cfg.heater] || [];
        const runs = [];
        let on = null;
        rows.forEach((r) => {
          const state = r.s ?? r.state;
          const t = r.lu !== undefined ? new Date(r.lu * 1000) : new Date(r.last_updated || r.last_changed);
          if (state === "on" && on === null) on = Math.max(0, hourOf(t));
          if (state !== "on" && on !== null) { runs.push([on, hourOf(t)]); on = null; }
        });
        if (on !== null) runs.push([on, hourOf(new Date())]);
        this._runs = runs;
        this._sig = ""; this._render();
      } catch (e) { this._runs = []; }
    }
    if (this._hasPanel("games") && now - this._loaded.games > 900000) {
      this._loaded.games = now;
      h.callWS({ type: "maiklubi_mcp/schedule" }).then((r) => {
        this._games = Array.isArray(r && r.events) ? r.events : [];
        this._sig = ""; this._render();
      }).catch(() => { this._loaded.games = Date.now() - 840000; /* myclub not ready: ask again in a minute */ });
    }
    if ((this._cfg.calendars || []).length && (now - this._loaded.agenda > 900000 || (this._agenda && this._agenda.day !== dayStart().getTime()))) {
      this._loaded.agenda = now;
      this._loadAgenda();
    }
    if ((this._cfg.school || []).length && now - this._loaded.cal > 1800000) {
      this._loaded.cal = now;
      const start = dayStart(), end = new Date(start.getTime() + 86400000);
      const spans = [];
      await Promise.all(this._cfg.school.map(async (k) => {
        try {
          const ev = await h.callApi("GET", `calendars/${k.calendar}?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`);
          ev.forEach((e) => {
            const a = e.start && e.start.dateTime, b = e.end && e.end.dateTime;
            if (a && b) spans.push([hourOf(new Date(a)), hourOf(new Date(b))]);
          });
        } catch (e) { /* calendar missing: no school bar */ }
      }));
      this._school = spans.length ? [Math.min(...spans.map((s) => s[0])), Math.max(...spans.map((s) => s[1]))] : null;
      this._sig = ""; this._render();
    }
  }

  /* The dishwasher and the washing machine: their last three days, so a load that finished while nobody
   * had Koti open, or before Home Assistant restarted, is still known. Read again after five minutes, as a
   * sleeping phone misses changes; between those, each change is added as it comes. */
  async _loadMachines(now) {
    const c = this._cfg, ids = [c.dishwasher, c.dishwasher && c.dishwasher_door, c.washer].filter(Boolean);
    if (!ids.length || this._readingMachines || now - (this._askedMachines || 0) < 300000) return;
    this._readingMachines = true; this._askedMachines = now;
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period", start_time: new Date(now - 3 * 86400000).toISOString(), end_time: new Date(now).toISOString(),
        entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false,
      });
      this._machines = Object.fromEntries(ids.map((id) => [id, pastRows(res[id])]));
      this._noteMachines();
      this._loaded.machines = now; this._sig = ""; this._render();
    } catch (e) { this._askedMachines = now - 240000; /* ask again in a minute */ }
    this._readingMachines = false;
  }

  _noteMachines() {
    Object.entries(this._machines).forEach(([id, rows]) => {
      const s = this._st(id), last = rows[rows.length - 1];
      if (s && (!last || last[1] !== s.state)) rows.push([Math.max(Date.parse(s.last_changed) || Date.now(), last ? last[0] : 0), s.state]);
    });
  }

  /* What still has to be emptied: [name, since, may be ticked off by hand] */
  _fullMachines() {
    const c = this._cfg, m = this._machines, list = [];
    if (m[c.dishwasher]) list.push(["Dishwasher", fullSince({ rows: m[c.dishwasher], door: m[c.dishwasher_door] || null }), false]);
    // The button's state is the moment it was last pressed
    if (m[c.washer]) list.push(["Washing machine", fullSince({ rows: m[c.washer], emptied: Date.parse(this._val(c.washer_emptied)) || null }), !!this._st(c.washer_emptied)]);
    return list.filter((q) => q[1] !== null);
  }

  /* ---------- pictures from the cameras: Home Assistant takes and keeps them, this page only shows them ---------- */
  async _loadPics() {
    for (const side of ["front", "back"]) {
      const pic = readPicture(this._val(this._cfg[`${side}_picture`])), had = this._pics[side];
      if (!pic) { if (had) delete this._pics[side]; continue; }
      const sig = `${pic.path}|${pic.at}`;
      // A link lasts a day; one that failed is asked for again after a minute
      if (had && had.sig === sig && Date.now() - had.asked < (had.failed ? 60000 : 43200000)) continue;
      const next = this._pics[side] = { sig, pic, asked: Date.now(), img: null, failed: false, shown: `${sig}|0` };
      try {
        const got = await this._hass.callWS({ type: "media_source/resolve_media", media_content_id: `media-source://media_source/local/${pic.path}` });
        if (!/^\/media\/local\//.test(got.url)) throw new Error("not a local picture");
        const img = new Image(); img.alt = side === "front" ? "Front of the house" : "Back garden"; img.src = got.url;
        await img.decode();
        next.img = img;
      } catch (e) { next.failed = true; }
      next.shown = `${sig}|${next.img ? 1 : 2}`;
      if (this._pics[side] === next) { this._sig = ""; this._render(); this._news(); }
    }
    this._news();
  }

  /* The loaded pictures are put into the page as they are, so a redraw doesn't fetch them again or make them blink */
  _hangPics(box) {
    box.querySelectorAll("[data-pic]").forEach((spot) => {
      const p = this._pics[spot.dataset.pic];
      if (p && p.img) spot.replaceChildren(p.img.cloneNode());
    });
  }

  _news() {
    const box = this.shadowRoot.getElementById("news"), p = this._pics.front;
    if (!box) return;
    const show = !!p && !!p.img && isNews(p.pic, this._putAway), sig = show ? p.shown : "";
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    box.classList.toggle("hide", !show);
    box.innerHTML = show ? `<button class="see" data-do="see" data-side="front"><span class="pic" data-pic="front"></span><span><b>Motion at the front door</b><span class="sub">${esc(hhmm(hourOf(new Date(p.pic.at))))}</span></span></button><button class="away" data-do="away" aria-label="Put away">×</button>` : "";
    if (show) this._hangPics(box);
  }

  _showPicture(side) {
    const p = this._pics[side], big = this.shadowRoot.getElementById("big");
    if (!p || !p.img) return;
    big.innerHTML = `<div><span><b>${side === "front" ? "Front" : "Back"}</b> <span class="sub">${esc(pictureWords(p.pic, new Date(), this._lang()))}</span></span><button class="act">Close</button></div>`;
    big.prepend(p.img.cloneNode());
    if (!big.open) big.showModal();
    if (side === "front") { this._putAway = p.pic.at; this._news(); }
  }

  /* The script lifts Privacy for a moment, takes both pictures and puts Privacy back */
  _takePictures() {
    const run = this._cfg.camera_script;
    if (!run || this._val(run) !== "off") return;
    this._call("script", "turn_on", this._cfg.camera_script);
    this._shooting = Date.now();
    setTimeout(() => {
      const done = ["front", "back"].filter((k) => this._cfg[`${k}_picture`]).filter((k) => { const pic = readPicture(this._val(this._cfg[`${k}_picture`])); return !pic || pic.at < this._shooting - 5000; });
      if (done.length) this._say(done.length > 1 ? "The cameras didn’t answer. Try again." : `The ${done[0]} camera didn’t answer. Try again.`);
    }, 45000);
  }

  async _loadAgenda() {
    const start = dayStart(), end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 2);  // tomorrow too, for the evening
    const span = `start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`;
    const before = this._agenda && this._agenda.day === start.getTime() ? this._agenda.lists : [];
    let failed = 0;
    const lists = await Promise.all(this._cfg.calendars.map(async (id, i) => {
      try {
        const events = await this._hass.callApi("GET", `calendars/${id}?${span}`);
        return Array.isArray(events) ? events : [];
      } catch (e) { failed++; return before[i] || []; }
    }));
    this._agenda = { day: start.getTime(), lists, failed };
    if (failed) this._loaded.agenda = Date.now() - 840000; // ask again in a minute
    this._sig = ""; this._render();
  }

  /* ---------- actions (the only services this page calls) ---------- */
  async _call(domain, service, entity, data = {}) {
    try {
      await this._hass.callService(domain, service, { ...data, entity_id: entity });
    } catch (err) {
      if (domain !== "switch") this._pending = null;
      this._say(`That did not work: ${(err && err.message) || err}`);
      this._sig = ""; this._render();
    }
  }

  _say(text) {
    const t = this.shadowRoot.getElementById("toast");
    if (!t) return;
    t.textContent = text;
    t.classList.remove("hide");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.add("hide"), 6000);
  }

  /* Wait for the lock to report the change; say so when it does not within a minute. */
  _expect(want, label, from) {
    const pending = this._pending = { want, label, since: Date.now(), from };
    setTimeout(() => {
      if (this._pending === pending) {
        this._pending = null;
        if (this._val(this._cfg.lock) !== want) this._say(`The lock did not answer. Check the door.`);
      }
      this._sig = ""; this._render();
    }, 60000);
  }

  _doorTap() {
    const lock = this._cfg.lock;
    if (!lock) return;
    const st = this._val(lock);
    if (this._pending || st === "locking" || st === "unlocking") return;
    if (st === "locked") {
      this._askUnlock();
    } else if (st === "unlocked" || st === "open") {
      // A re-lock script also cancels the timed-unlock window; a plain lock would be undone
      // by an automation that keeps the door open while that timer runs.
      if (this._cfg.relock_script) this._call("script", "turn_on", this._cfg.relock_script);
      else this._call("lock", "lock", lock);
      this._expect("locked", "Locking…", st);
    }
    this._sig = ""; this._render();
  }

  /* Unlocking always waits for an answer to a question, so that no quick double tap can open the door */
  _askUnlock(tell) {
    this._sure("Unlock the front door?", "Unlock", () => {
      if (this._pending || this._val(this._cfg.lock) !== "locked") return;
      if (this._cfg.unlock_script) this._call("script", "turn_on", this._cfg.unlock_script);
      else this._call("lock", "unlock", this._cfg.lock);
      this._expect("unlocked", "Unlocking…", "locked");
      if (this._tab === "house") this._say("Unlocking the front door…");
      this._sig = ""; this._render();
    }, tell);
  }

  _askHeater(tell) {
    this._sure("Start the car heater? It burns fuel.", "Start", () => {
      if (this._val(this._cfg.heater) === "on") return;
      this._call("switch", "turn_on", this._cfg.heater);
      this._say("Starting the car heater…");
    }, tell);
  }

  _heaterTap() {
    const sw = this._cfg.heater;
    if (!sw) return;
    // Starting burns fuel, so it is asked first, like the door. Stopping is not.
    if (this._val(sw) === "on") this._call("switch", "turn_off", sw);
    else this._askHeater();
  }

  /* Charging can be started and stopped at any time, so it takes one tap */
  _chargerTap() {
    const plug = this._cfg.charger;
    if (!plug || !this._val(plug)) return;
    this._call("switch", this._val(plug) === "on" ? "turn_off" : "turn_on", plug);
  }

  /* Power in watts, or null when no power sensor is chosen or it does not answer */
  _chargerW() {
    const w = this._num(this._cfg.charger_power);
    return w === null ? null : w * (this._unit(this._cfg.charger_power) === "kW" ? 1000 : 1);
  }

  /* Tell the house page how the charger is, whenever that changes */
  _tellCharger() {
    const house = this._house;
    if (!house || !house.asked || !this._cfg.charger || !house.frame.contentWindow) return;
    const now = { koti: "charger", state: this._val(this._cfg.charger), watts: this._chargerW() };
    const sig = JSON.stringify(now);
    if (sig === house.charger) return;
    house.charger = sig;
    house.frame.contentWindow.postMessage(now, "*");
  }

  /* Tell the house page which cleaning scripts it may offer, by the names they have in Home Assistant */
  _tellRobot() {
    const house = this._house;
    if (!house || !house.asked || !this._cfg.robot || !house.frame.contentWindow) return;
    const rooms = (this._cfg.robot_scripts || []).filter((id) => this._st(id))
      .map((id) => ({ id, name: String(this._st(id).attributes.friendly_name || id) }));
    const many = !!(this._cfg.robot_rooms_script && this._st(this._cfg.robot_rooms_script));
    const sig = JSON.stringify([rooms, many]);
    if (sig === house.robot) return;
    house.robot = sig;
    house.frame.contentWindow.postMessage({ koti: "robot", rooms, many }, "*");
  }

  /* Tell the house page which of the dishwasher's buttons it may offer */
  _tellDish() {
    const house = this._house;
    if (!house || !house.asked || !house.frame.contentWindow) return;
    const c = this._cfg, can = [c.dishwasher_start && "start", c.dishwasher_stop && "stop", c.dishwasher_power && "on", c.dishwasher_program && "program", (c.dishwasher_options || []).length && "option"].filter(Boolean);
    const options = c.dishwasher_options || [], sig = `${can.join()} ${options.join()}`;
    if (!can.length || sig === house.dish) return;
    house.dish = sig;
    house.frame.contentWindow.postMessage({ koti: "dishwasher", can, options }, "*");
  }

  /* Tell the house page what the chosen speakers and TV are playing. Pictures go separately, as
   * small copies inside the message, because the frame has no network of its own. */
  _tellMedia() {
    const house = this._house, c = this._cfg;
    if (!house || !house.asked || !house.frame.contentWindow) return;
    const ids = Array.isArray(c.music_players) ? c.music_players : [];
    if (!ids.length && !c.tv_player && !c.tv_remote) return;
    const one = (id) => {
      const st = this._st(id), a = (st && st.attributes) || {}, text = (v) => String(v || "").slice(0, 120);
      return { id, name: text(a.friendly_name || id), state: st ? st.state : "unavailable", title: text(a.media_title),
        artist: text(a.media_artist), app: text(a.app_name), volume: typeof a.volume_level === "number" ? a.volume_level : null,
        search: !!(a.supported_features & SEARCH_MEDIA) };
    };
    const now = { koti: "media", players: ids.map(one), tv: c.tv_player ? one(c.tv_player) : null, remote: !!c.tv_remote };
    const sig = JSON.stringify(now);
    if (sig !== house.media) { house.media = sig; house.frame.contentWindow.postMessage(now, "*"); }
    for (const id of [...ids, c.tv_player].filter(Boolean)) this._tellArt(house, id);
  }

  async _tellArt(house, id) {
    const st = this._st(id), url = (st && st.attributes.entity_picture) || "";
    const art = house.art || (house.art = {});
    if (art[id] === url || (!url && art[id] === undefined)) return;
    art[id] = url;
    let data = "";
    // only Home Assistant's own picture links, never an address from outside
    if (url.startsWith("/") && !url.startsWith("//")) {
      try {
        const res = await fetch(url, { credentials: "same-origin" });
        if (res.ok) {
          const pic = await createImageBitmap(await res.blob()), k = Math.min(1, 320 / Math.max(pic.width, pic.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(pic.width * k));
          canvas.height = Math.max(1, Math.round(pic.height * k));
          canvas.getContext("2d").drawImage(pic, 0, 0, canvas.width, canvas.height);
          data = canvas.toDataURL("image/jpeg", 0.8);
        }
      } catch (e) { data = ""; }
    }
    if (this._house === house && art[id] === url && house.frame.contentWindow) house.frame.contentWindow.postMessage({ koti: "art", id, data }, "*");
  }

  /* Music on a chosen speaker (or the chosen TV's player). The page can browse the speaker's own
   * library, and play only something Koti has just listed for it. */
  async _houseMedia(house, msg, tell, no) {
    const c = this._cfg, speakers = Array.isArray(c.music_players) ? c.music_players : [];
    const id = [...speakers, c.tv_player].find((x) => x && x === msg.id);
    if (!id) return no("Koti may not use that player yet. Choose it under Settings, Devices & services, Koti, Configure.");
    const st = this._st(id);
    if (!st || st.state === "unavailable") return no("That player is not answering.");
    const order = { playpause: "media_play_pause", next: "media_next_track", previous: "media_previous_track",
      louder: "volume_up", quieter: "volume_down" }[["playpause", "next", "previous", "louder", "quieter"].find((g) => g === msg.go)];
    if (order) { this._call("media_player", order, id); return; }
    if (!speakers.includes(id)) return;
    const offered = house.offered || (house.offered = new Map());
    // one line of a library or a search, remembered so that only listed things can be opened or played
    const listed = (items) => (items || [])
      .filter((i) => typeof i.media_content_id === "string" && !i.media_content_id.startsWith("media-source://"))
      .slice(0, 200)
      .map((i) => {
        offered.set(i.media_content_id, { type: i.media_content_type, play: !!i.can_play });
        return { id: i.media_content_id, title: String(i.title || "").slice(0, 120), play: !!i.can_play, open: !!i.can_expand,
          kind: ["artist", "album"].includes(i.media_class) ? i.media_class : "" };
      });
    if (msg.go === "search") {
      const query = typeof msg.query === "string" ? msg.query.trim().slice(0, 80) : "";
      if (!query || !(st.attributes.supported_features & SEARCH_MEDIA)) return;
      try {
        const res = await this._hass.callWS({ type: "media_player/search_media", entity_id: id, search_query: query,
          media_filter_classes: ["artist", "album"] });
        tell({ koti: "search", id, query: msg.query, items: listed(res && res.result) });
      } catch (e) { tell({ koti: "search", id, query: msg.query, error: true }); }
    } else if (msg.go === "browse") {
      const at = msg.content_id === undefined ? null : offered.get(msg.content_id);
      if (at === undefined) return;
      try {
        const res = await this._hass.callWS({ type: "media_player/browse_media", entity_id: id,
          ...(at ? { media_content_id: msg.content_id, media_content_type: at.type } : {}) });
        const items = listed(res && res.children);
        tell({ koti: "browse", id, at: at ? msg.content_id : null, items });
      } catch (e) { tell({ koti: "browse", id, at: at ? msg.content_id : null, error: true }); }
    } else if (msg.go === "choose") {
      const item = offered.get(msg.content_id);
      if (!item || !item.play) return;
      this._call("media_player", "play_media", id, { media_content_id: msg.content_id, media_content_type: item.type });
    }
  }

  _moreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  /* Koti opens on the house. Without a house file, or when it can't be read, it opens on Today. */
  async _openFirst() {
    this._fresh = false;
    await this._showTab("house");
    if (this._tab === "house" && !this._house && this.isConnected) this._showTab("today");
  }

  /* ---------- tabs showing the other apps' own pages ---------- */
  async _showTab(tab, link = "") {
    this._scrollY[this._tab] = window.scrollY;
    this._tab = tab;
    if (this._sureDone && !this.shadowRoot.getElementById("sure").classList.contains("hide")) this._sureDone(false);
    this._sig = "";
    this._render();
    const settle = () => { if (this._tab === tab) window.scrollTo(0, this._scrollY[tab] || 0); };
    settle();
    this._houseAwake();
    this._houseFull();
    if (tab === "today") { this._load(); return; }
    // Each page has its own box that stays put, so going back to it finds it as it was, and a
    // page that loads slowly can only ever appear in its own box.
    const host = this._slots[tab];
    if (tab === "house") await this._showHouse(host);
    else if (tab === "power") await this._showPower(host);
    else if (tab === "food") await this._showFood(host, link);
    else await this._showApp(host, tab);
    settle();
  }

  async _showApp(host, tab) {
    if (this._embeds[tab] || this._opening === tab) return;
    this._opening = tab;
    const path = (this._cfg.tabs || {})[tab];
    try {
      const panels = await this._hass.callWS({ type: "get_panels" });
      const p = panels[path];
      const custom = p && p.config && p.config._panel_custom;
      if (!custom || !custom.module_url || !custom.name) throw new Error("missing");
      await import(custom.module_url);
      await customElements.whenDefined(custom.name);
      const el = document.createElement(custom.name);
      el.toggleAttribute("embedded", true);
      el.narrow = this._narrow;
      el.route = { prefix: `/${path}`, path: "" };
      el.panel = p;
      el.hass = this._hass;
      this._embeds[tab] = el;
      host.replaceChildren(el);
    } catch (e) {
      const app = { heating: "Thermo (house heating)", car: "Eberspächer (Optima)", games: "maiklubi (myclub)" }[tab];
      host.innerHTML = `<div class="empty"><b>Not available</b>This tab shows the ${esc(app)} page. Check that it is installed and set up, then open the tab again.</div>`;
    } finally {
      if (this._opening === tab) this._opening = null;
    }
  }

  /* The Power tab is drawn here, by power-view.js (read-only: history, statistics and the
   * two integrations' quarter-hour readings). Loaded with the panel's own ?v= suffix so a
   * new version reaches phones. */
  async _showPower(host) {
    try {
      if (!this._powerMod) this._powerMod = await import(new URL("./power-view.js" + new URL(import.meta.url).search, import.meta.url));
      if (!this._power) {
        const box = document.createElement("div");
        this._power = { box, view: this._powerMod.createPowerView(box, () => ({ hass: this._hass, cfg: this._cfg })) };
      }
      host.replaceChildren(this._power.box);
      this._power.view.update();
    } catch (e) {
      host.innerHTML = `<div class="empty"><b>Power tab unavailable</b>The page could not load. Reload the app.</div>`;
    }
  }

  /* The House tab: a 3D page of your own home, stored on this Home Assistant and never part of
   * Koti itself. It runs in a sealed frame: its own origin, so it cannot reach this page, your
   * login or your storage, and no network, so what it is told stays in it. All it can do is
   * send one template (which Home Assistant only ever reads) and draw the answers. */
  async _showHouse(host) {
    if (this._house || this._houseOpening) return;
    this._houseOpening = true;
    try {
      const { html } = await this._hass.callWS({ type: "koti/house" });
      if (!html) { this._pickHouse(host); return; }
      const rules = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; form-action 'none'";
      const frame = document.createElement("iframe");
      frame.className = "frame";
      frame.title = "House in 3D";
      frame.setAttribute("sandbox", "allow-scripts");
      const house = this._house = { frame, unsub: null, asked: false };
      house.listen = (ev) => { if (ev.source === frame.contentWindow && ev.data) this._houseSays(house, ev.data, host); };
      window.addEventListener("message", house.listen);
      frame.srcdoc = `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="${rules}">${html.slice("<!doctype html>".length)}`;
      host.replaceChildren(frame);
    } catch (e) {
      host.innerHTML = `<div class="empty"><b>House is not available</b>Restart Home Assistant to finish updating Koti, then open the tab again.</div>`;
    } finally { this._houseOpening = false; }
  }

  async _houseSays(house, msg, host) {
    const tell = (data) => { if (this._house === house && house.frame.contentWindow) house.frame.contentWindow.postMessage(data, "*"); };
    if (msg.koti === "do") { this._houseDo(house, msg, tell); return; }
    if (msg.koti === "past") { this._housePast(house, msg, tell); return; }
    if (msg.koti === "replace") { this._closeHouse(); this._pickHouse(host); return; }
    if (msg.koti === "full") { house.full = true; this._houseFull(); return; }
    if (msg.koti !== "ask" || house.asked || typeof msg.template !== "string") return;
    house.asked = true;
    this._houseAwake();
    this._tellCharger();
    this._tellRobot();
    this._tellDish();
    this._tellMedia();
    try {
      const unsub = await this._hass.connection.subscribeMessage(
        (ev) => tell(ev && ev.result !== undefined ? { koti: "data", result: ev.result } : { koti: "error" }),
        { type: "render_template", template: msg.template });
      if (this._house === house) house.unsub = unsub; else unsub();
    } catch (e) { tell({ koti: "error" }); }
  }

  /* What the house page may have done. It can only name things chosen in the options, and
   * unlocking, starting the heater and switching many lights at once wait for a tap here,
   * outside the frame, so nothing in the file can do them by itself. */
  _houseDo(house, msg, tell) {
    if (this._tab !== "house" || this._house !== house) return;
    const no = (text) => { this._say(text); tell({ koti: "undo" }); };
    if (msg.what === "door") {
      const st = this._val(this._cfg.lock);
      if (!this._cfg.lock || !st) return no("The door lock is not answering.");
      if (msg.on === (st === "locked")) return;
      if (this._pending && st === this._pending.want) this._pending = null;  // done: the Today page would clear this
      if (this._pending || st === "locking" || st === "unlocking") return no("The lock is still moving. Try again in a moment.");
      if (msg.on) { this._doorTap(); this._say("Locking the front door…"); }
      else this._askUnlock(tell);
    } else if (msg.what === "heater") {
      const st = this._val(this._cfg.heater);
      if (!this._cfg.heater || !st) return no("The car heater is not answering.");
      if (msg.on === (st === "on")) return;
      if (!msg.on) { this._heaterTap(); this._say("Stopping the car heater…"); }
      else this._askHeater(tell);
    } else if (msg.what === "charger") {
      const st = this._val(this._cfg.charger);
      if (!this._cfg.charger || !st) return no("The car charger is not answering.");
      if (msg.on === (st === "on")) return;
      this._chargerTap();
      this._say(msg.on ? "Turning the car charger on…" : "Turning the car charger off…");
    } else if (msg.what === "robot") {
      // a chosen cleaning script, or one of three plain orders; nothing else the page may name
      const st = this._val(this._cfg.robot);
      if (!this._cfg.robot || !st) return no("The hoover is not answering.");
      const order = { pause: "pause", start: "start", home: "return_to_base" }[["pause", "start", "home"].find((g) => g === msg.go)];
      const many = this._cfg.robot_rooms_script, going = !!many && this._val(many) === "on";
      // sending it home also drops the rooms still waiting their turn
      if (order === "return_to_base" && going) this._call("script", "turn_off", many);
      if (order) { this._call("vacuum", order, this._cfg.robot); return; }
      const several = Array.isArray(msg.runs), runs = several ? [...new Set(msg.runs)] : [msg.run];
      if (!runs.length || !runs.every((id) => (this._cfg.robot_scripts || []).includes(id)) || (several && !many)) return no("Koti may not run that. Choose it under Settings, Devices & services, Koti, Configure.");
      if (going) return no("It is still working through the rooms you ticked.");
      if (!["docked", "idle"].includes(st)) return no("The hoover is busy. Send it home first.");
      if (several) this._call("script", "turn_on", many, { variables: { rooms: runs } });
      else this._call("script", "turn_on", msg.run);
    } else if (msg.what === "heating") {
      // only rooms chosen in the options, and only these three settings; "Normal" is Home Assistant's "home"
      const label = { eco: "Eco", home: "Normal", boost: "Boost" }[["eco", "home", "boost"].find((m) => m === msg.mode)];
      if (!label) return;
      if (!(this._cfg.house_heating || []).includes(msg.id)) return no("Koti may not set that room's heating yet. Choose it under Settings, Devices & services, Koti, Configure.");
      const st = this._st(msg.id);
      if (!st || BAD.has(st.state)) return no("That room's heating is not answering.");
      if (st.state === "off") return no("The heating is switched off there. Turn it on in the Heating tab first.");
      if (!(st.attributes.preset_modes || []).includes(msg.mode)) return no(`That room has no ${label} setting.`);
      if (st.attributes.preset_mode !== msg.mode) this._call("climate", "set_preset_mode", msg.id, { preset_mode: msg.mode });
    } else if (msg.what === "lights" && Array.isArray(msg.ids)) {
      const mine = new Set(this._cfg.house_controls || []);
      const chosen = [...new Set(msg.ids)].filter((id) => mine.has(id));
      if (!chosen.length) return no("Koti may not switch that yet. Choose it under Settings, Devices & services, Koti, Configure.");
      const ids = chosen.filter((id) => this._val(id));
      if (!ids.length) return no("That light is offline in Home Assistant.");
      const go = () => ["light", "switch"].forEach((domain) => {
        const some = ids.filter((id) => id.startsWith(`${domain}.`));
        if (some.length) this._call(domain, msg.on === true ? "turn_on" : "turn_off", some);
      });
      if (ids.length > 8) this._sure(`Turn ${msg.on === true ? "on" : "off"} ${ids.length} lights?`, msg.on === true ? "Turn on" : "Turn off", go, tell);
      else go();
    } else if (msg.what === "media") {
      this._houseMedia(house, msg, tell, no);
    } else if (msg.what === "remote") {
      // the chosen TV remote, and only these keys
      const id = this._cfg.tv_remote, st = id && this._st(id);
      if (!st || st.state === "unavailable") return no("The TV remote is not answering.");
      const key = ["up", "down", "left", "right", "select", "menu", "home", "play_pause", "skip_backward", "skip_forward", "volume_up", "volume_down"].find((k) => k === msg.key);
      if (key) this._call("remote", "send_command", id, { command: key });
      else if (msg.key === "on" || msg.key === "off") this._call("remote", `turn_${msg.key}`, id);
    } else if (msg.what === "dishwasher") {
      // only the chosen buttons, switch and list; starting and stopping wait for a tap here, outside the frame
      const press = { start: this._cfg.dishwasher_start, stop: this._cfg.dishwasher_stop }[msg.go === "start" || msg.go === "stop" ? msg.go : ""];
      if (msg.go === "program") {
        // choosing a programme starts nothing; only one of the machine's own list is passed on
        const list = this._cfg.dishwasher_program, st = list && this._st(list), options = (st && st.attributes.options) || [];
        if (!list) return no("Koti may not do that yet. Choose the dishwasher under Settings, Devices & services, Koti, Configure.");
        if (st && st.state !== "unavailable" && options.includes(msg.program)) this._call("select", "select_option", list, { option: msg.program });
        else return no("The dishwasher can't change programme now.");
      } else if (msg.go === "option") {
        // a wash option starts nothing; only a switch chosen in the settings is touched
        const options = this._cfg.dishwasher_options || [], st = options.includes(msg.option) && this._st(msg.option);
        if (st && (st.state === "on" || st.state === "off")) this._call("switch", msg.on === true ? "turn_on" : "turn_off", msg.option);
        else return no("The dishwasher can't change that option now.");
      } else if (msg.go === "on") {
        const power = this._cfg.dishwasher_power;
        if (!power || !this._val(power)) return no("The dishwasher is not answering.");
        this._call("switch", "turn_on", power);
      } else {
        const st = press && this._st(press);
        if (!press) return no("Koti may not do that yet. Choose the dishwasher under Settings, Devices & services, Koti, Configure.");
        if (!st || st.state === "unavailable") return no("The dishwasher can't do that now. Check that it is on, closed and allows remote start.");
        const start = msg.go === "start", go = () => { this._call("button", "press", press); };
        this._sure(start ? "Start the dishwasher?" : "Stop the dishwasher?", start ? "Start" : "Stop", go, tell);
      }
    }
  }

  /* One past day for the house page to replay, read from Home Assistant's history. Only reads, and
   * pastAsk leaves out the motion sensors. The charger is added here, as only the options know it. */
  async _housePast(house, msg, tell) {
    if (this._tab !== "house" || this._house !== house) return;
    const id = msg.id, ask = pastAsk(msg, this._hass.states), charger = this._cfg.charger, power = this._cfg.charger_power;
    if (!ask) return tell({ koti: "past", id, error: true });
    tell({ koti: "past", id, wait: true });
    const span = { start_time: new Date(ask.from).toISOString(), end_time: new Date(ask.to).toISOString() };
    const history = (ids, more) => ids.length ? this._hass.callWS({
      type: "history/history_during_period", ...span, entity_ids: ids, significant_changes_only: false, ...more,
    }) : {};
    const extra = Object.keys(ask.attributes), means = [...new Set([...ask.means, ...(power ? [power] : [])])];
    try {
      const [plain, full, mean] = await Promise.all([
        history([...new Set([...ask.states, ...(charger ? [charger] : [])])], { minimal_response: true, no_attributes: true }),
        history(extra, { minimal_response: false, no_attributes: false }),
        means.length ? this._hass.callWS({ type: "recorder/statistics_during_period", ...span, statistic_ids: means, period: "5minute", types: ["mean"], units: { power: "W" } }) : {},
      ]);
      const states = {}, averages = {};
      ask.states.forEach((e) => { states[e] = pastRows(plain[e]); });
      extra.forEach((e) => { states[e] = pastRows(full[e], ask.attributes[e]); });
      ask.means.forEach((e) => { averages[e] = pastMeans(mean[e]); });
      tell({ koti: "past", id, states, means: averages, charger: charger ? { state: pastRows(plain[charger]), watts: power ? pastMeans(mean[power]) : [] } : null });
    } catch (e) { tell({ koti: "past", id, error: true }); }
  }

  /* A question at the bottom of the page. It closes by itself after 15 seconds, and for the first moment
   * the yes button does nothing, so the second half of a double tap can't press it. */
  _sure(question, yes, then, tell = () => {}) {
    const box = this.shadowRoot.getElementById("sure"), opened = Date.now();
    if (this._sureDone && !box.classList.contains("hide")) this._sureDone(false);
    const back = this.shadowRoot.activeElement && this.shadowRoot.activeElement.dataset.do;
    box.setAttribute("aria-label", question);
    box.innerHTML = `<b>${esc(question)}</b><div><button class="act no">Cancel</button><button class="act heat">${esc(yes)}</button></div>`;
    box.classList.remove("hide");
    const [cancel, ok] = box.querySelectorAll("button");
    const done = (act) => { clearTimeout(this._sureTimer); box.classList.add("hide"); box.replaceChildren(); box.onkeydown = null; this._sureDone = null;
      const from = back && this.shadowRoot.querySelector(`[data-do="${back}"]`);
      if (from) from.focus({ preventScroll: true });
      if (act) then(); else tell({ koti: "undo" }); };
    clearTimeout(this._sureTimer);
    this._sureTimer = setTimeout(() => done(false), 15000);
    cancel.addEventListener("click", () => done(false));
    ok.addEventListener("click", () => { if (Date.now() - opened > 400) done(true); });
    box.onkeydown = (ev) => {
      if (ev.key === "Escape") { ev.stopPropagation(); done(false); }
      else if (ev.key === "Tab") { ev.preventDefault(); (this.shadowRoot.activeElement === cancel ? ok : cancel).focus(); }
    };
    cancel.focus({ preventScroll: true });
    this._sureDone = done;
  }

  /* A house file with its own pull-up panel asks for the whole screen on a phone. It is told how much of
   * the bottom the tabs cover. Older files never ask, and keep the page they were made for. */
  _houseFull() {
    const house = this._house, full = !!(house && house.full && this._narrow && this._tab === "house");
    this.toggleAttribute("full", full);
    if (!house || !house.full || !house.frame.contentWindow || this._tab !== "house") return;
    const tabs = full && this.shadowRoot.querySelector(".tabs");
    house.frame.contentWindow.postMessage({ koti: "inset", bottom: tabs ? Math.max(0, Math.round(window.innerHeight - tabs.getBoundingClientRect().top)) : 0 }, "*");
  }

  /* The drawing stops while another tab is open, to save the battery */
  _houseAwake() {
    const win = this._house && this._house.frame.contentWindow;
    if (win) win.postMessage({ koti: "show", on: this._tab === "house" }, "*");
  }

  _closeHouse() {
    const house = this._house;
    this._house = null;
    if (!house) return;
    window.removeEventListener("message", house.listen);
    if (house.unsub) Promise.resolve(house.unsub()).catch(() => {});
    house.frame.remove();
    this._houseFull();
  }

  _pickHouse(host) {
    const admin = !!(this._hass.user && this._hass.user.is_admin);
    host.innerHTML = `<div class="empty pick"><b>Your house in 3D</b>${admin
      ? `<span>Choose your house file (koti-house.html). It is kept on this Home Assistant only.</span>
        <button class="act heat" id="pick">Choose the house file</button><input type="file" id="file" accept=".html,text/html" class="hide" aria-label="House file">`
      : `<span>No house file yet. An admin can add one here.</span>`}</div>`;
    if (!admin) return;
    const input = host.querySelector("#file"), button = host.querySelector("#pick");
    button.addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      button.disabled = true;
      button.textContent = "Saving…";
      try {
        if (file.size > 3000000) throw new Error("The file is too big");
        await this._hass.callWS({ type: "koti/house/set", html: await file.text() });
        await this._showHouse(host);
      } catch (e) {
        this._say(`The house file was not saved: ${(e && e.message) || e}`);
        input.value = "";
        button.disabled = false;
        button.textContent = "Choose the house file";
      }
    });
  }

  /* The Food tab: the chosen app's own page (Ruoka's Recipes), the way Home Assistant opens
   * an app's page: ask the Supervisor for an ingress session and the app's ingress address,
   * then show that address. Only admins may do this, as for any app page. */
  /* link is "#recipe=<id>" or "#plans": the Recipes page opens that view, also when it is
   * already loaded, since only the address's hash changes */
  async _showFood(host, link = "") {
    const slug = this._cfg.food_app;
    if (this._food && this._food.isConnected) {
      if (link) this._food.src = this._foodBase + link;
      return;
    }
    if (this._foodOpening) return;
    this._foodOpening = true;
    host.replaceChildren();
    try {
      const sup = (endpoint, method = "get", data) =>
        this._hass.callWS({ type: "supervisor/api", endpoint, method, ...(data ? { data } : {}) });
      const info = await sup(`/addons/${slug}/info`);
      if (!info || !info.ingress || typeof info.ingress_url !== "string" || !info.ingress_url.startsWith("/api/hassio_ingress/")) throw new Error("no ingress");
      let session = (await sup("/ingress/session", "post")).session;
      const setCookie = (sess) => {
        document.cookie = `ingress_session=${sess};path=/api/hassio_ingress/;SameSite=Strict${location.protocol === "https:" ? ";Secure" : ""}`;
      };
      setCookie(session);
      clearInterval(this._foodTimer);
      this._foodTimer = setInterval(async () => {
        try { await sup("/ingress/validate_session", "post", { session }); }
        catch (e) { try { session = (await sup("/ingress/session", "post")).session; setCookie(session); } catch (_) { /* tab shows HA's own error */ } }
      }, 60000);
      const frame = document.createElement("iframe");
      frame.className = "frame";
      frame.title = "Recipes";
      this._foodBase = info.ingress_url;
      frame.src = info.ingress_url + link;
      this._food = frame;
      host.append(frame);
    } catch (e) {
      host.innerHTML = `<div class="empty"><b>Food is not available here</b>The Food tab needs an admin login and the Recipes app (${esc(slug)}) running.</div>`;
    } finally { this._foodOpening = false; }
  }

  /* ---------- drawing ---------- */
  _render() {
    if (!this._hass || !HOME_CSS) return;
    const root = this.shadowRoot, first = this._fresh && this.isConnected;
    if (!root.getElementById("today")) {
      root.innerHTML = `<style>${HOME_CSS}${CSS}</style>
        <div class="bar">
          <button class="menu" id="menu" aria-label="Open sidebar">${svg("menu", "currentColor", 22)}</button>
          <div class="brand">Koti</div>
          <nav class="tabs" aria-label="Pages">${Object.entries(TABS).map(([key, label]) => `<button data-tab="${key}">${svg(key, "currentColor", 20)}<span>${label}</span></button>`).join("")}</nav>
        </div>
        <div id="today"></div>
        ${Object.keys(TABS).filter((key) => key !== "today").map((key) => `<div class="embed" data-slot="${key}"></div>`).join("")}
        <div id="sure" class="sure hide" role="alertdialog" aria-label="Are you sure?"></div>
        <div id="news" class="news hide" role="status"></div>
        <dialog id="big" aria-label="Camera picture"></dialog>
        <div id="toast" class="k-toast hide" role="status"></div>`;
      root.querySelectorAll("[data-slot]").forEach((box) => { this._slots[box.dataset.slot] = box; });
      root.getElementById("menu").addEventListener("click", () =>
        this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true })));
      root.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => this._showTab(b.dataset.tab)));
      root.getElementById("today").addEventListener("click", (ev) => this._click(ev));
      root.getElementById("news").addEventListener("click", (ev) => this._click(ev));
      root.getElementById("big").addEventListener("click", (ev) => { if (ev.target.closest("button") || ev.target.id === "big") ev.currentTarget.close(); });
    }
    if (first) { this._openFirst(); return; }
    root.querySelectorAll(".tabs button").forEach((b) => {
      const tab = b.dataset.tab;
      b.setAttribute("aria-pressed", String(tab === this._tab));
      b.classList.toggle("hide", (tab === "food" && !this._cfg.food_app) || (tab === "games" && !this._hasPanel("games")));
    });
    root.getElementById("today").classList.toggle("hide", this._tab !== "today");
    Object.entries(this._slots).forEach(([tab, box]) => box.classList.toggle("hide", tab !== this._tab));
    if (this._tab !== "today") return;

    const sig = JSON.stringify([this._ids().map((id) => { const s = this._st(id); return s ? [s.state, s.attributes.entity_picture, s.attributes.days ? JSON.stringify(s.attributes.days) : 0] : null; }),
      this._prices().length, this._runs, this._school, !!this._pending, this._games.length, this._agenda && this._agenda.day, this._loaded.machines, Object.values(this._pics).map((p) => p.shown), this._lang()]);
    if (sig === this._sig) return;
    this._sig = sig;
    // Drawing the page again must not lose the place of someone using a keyboard or a screen reader
    const page = root.getElementById("today"), had = page.contains(root.activeElement) ? [...page.querySelectorAll("button")].indexOf(root.activeElement) : -1;
    const kind = had < 0 ? "" : root.activeElement.dataset.do;
    page.innerHTML = this._todayHtml();
    const again = had < 0 ? null : page.querySelectorAll("button")[had];
    if (again && again.dataset.do === kind) again.focus({ preventScroll: true });
    this._hangPics(page);
    this._watchPlot();
  }

  _click(ev) {
    const t = ev.target.closest("[data-do]");
    if (!t) return;
    const what = t.dataset.do;
    if (what === "door") this._doorTap();
    else if (what === "heater") this._heaterTap();
    else if (what === "charger") this._chargerTap();
    else if (what === "emptied") this._call("input_button", "press", this._cfg.washer_emptied);
    else if (what === "pictures") this._takePictures();
    else if (what === "see") this._showPicture(t.dataset.side);
    else if (what === "away") { this._putAway = (this._pics.front || { pic: {} }).pic.at; this._news(); }
    else if (what === "info") this._moreInfo(t.dataset.entity);
    else if (what === "tab") this._showTab(t.dataset.tab);
    else if (what === "dish") {
      if (this._cfg.food_app) this._showTab("food", t.dataset.recipe ? `#recipe=${encodeURIComponent(t.dataset.recipe)}` : "#plans");
      else this._moreInfo(this._cfg.dinner);
    }
  }

  _todayHtml() {
    const c = this._cfg, lang = this._lang();
    const now = new Date();
    const date = now.toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long" });

    // Door
    const lockSt = this._val(c.lock);
    const pend = this._pending;
    if (pend && lockSt === pend.want) this._pending = null;
    const waiting = this._pending && !["locking", "unlocking", "jammed"].includes(lockSt) ? this._pending.label : "";
    const door = doorState({ hasLock: !!c.lock, lock: lockSt, waiting,
      front: sensorState(c.front_door, this._st(c.front_door)), back: sensorState(c.back_door, this._st(c.back_door)) });
    const bat = this._num(c.lock_battery);
    // Price
    const prices = this._prices();
    const nowH = hourOf(now);
    const look = priceOutlook({ prices, price: this._num(c.price), avg: this._num(c.price_average), hour: nowH });
    const { now: priceNow, avg, cheap: cheapNow, until: cheapUntil, from: cheapFrom } = look;

    const h1 = [door.headline];
    if (cheapNow && cheapUntil !== null) h1.push(cheapUntil >= 24 ? "Power is cheap for the rest of today." : `Power is cheap until ${hhmm(cheapUntil)}.`);
    else if (priceNow !== null && avg !== null && priceNow > avg * 1.3) h1.push("Power is pricey now.");

    const out = this._num(c.outdoor), inn = this._num(c.indoor);
    const wx = [out !== null ? `<div class="tap" data-do="info" data-entity="${esc(c.outdoor)}"><b>${this._fmt(out)}°</b><span>outside</span></div>` : "",
      inn !== null ? `<div class="tap" data-do="info" data-entity="${esc(c.indoor)}"><b>${this._fmt(inn)}°</b><span>inside</span></div>` : ""].join("");

    // Machines to empty
    const fullOnes = this._fullMachines();
    const full = fullOnes.length ? `<div class="card full">${fullOnes.map(([name, since, tick]) => `<div><span><span class="h">${esc(name)} needs emptying</span><span class="sub">${esc(finishedWords(since, now, lang))}</span></span>
      ${tick ? `<button class="act" data-do="emptied" aria-label="${esc(name)} emptied">Emptied</button>` : ""}</div>`).join("")}</div>` : "";

    // The cameras' newest pictures
    const sides = [["front", "Front"], ["back", "Back"]].filter(([k]) => c[`${k}_picture`]), busy = this._val(c.camera_script) === "on";
    const cams = sides.length ? `<div class="card cams"><div class="row"><span class="h">Cameras</span>${c.camera_script ? `<button class="act" data-do="pictures" ${busy || !this._val(c.camera_script) ? "disabled" : ""}>${busy ? "Taking pictures…" : "Take snapshots"}</button>` : ""}</div>
      <div class="shots">${sides.map(([k, name]) => { const p = this._pics[k]; return p && p.img
        ? `<button class="shot" data-do="see" data-side="${k}"><span class="pic" data-pic="${k}"></span><b>${esc(name)}</b><span class="sub">${esc(pictureWords(p.pic, now, lang))}</span></button>`
        : `<div class="shot"><span class="none">${p ? p.failed ? "The picture could not be loaded" : "Loading…" : "No picture yet"}</span><b>${esc(name)}</b></div>`; }).join("")}</div></div>` : "";

    // Car
    const batt = this._num(c.car_battery), fuel = this._num(c.car_fuel), range = this._num(c.car_range), cost = this._num(c.car_cost);
    const heaterOn = this._val(c.heater) === "on";
    const hs = (this._val(c.heater_status) || "").toUpperCase();
    const heaterBusy = hs === "ACTIVATION_REQUESTED" ? "Starting…" : hs === "DEACTIVATION_REQUESTED" ? "Stopping…" : "";
    const carLine = [range !== null ? `${this._fmt(range, 0)} km electric` : "", fuel !== null ? `fuel ${this._fmt(fuel, 0)}%` : "",
      cost !== null ? `€${this._fmt(cost, 2)} this month` : ""].filter(Boolean).join(" · ");
    const plug = this._val(c.charger), plugW = this._chargerW();
    const plugLine = plug === "on" ? (plugW === null ? "Charger on" : plugW > 60 ? `Charging at ${this._fmt(plugW / 1000, 1)} kW` : "Charger on, car not charging") : "";
    const car = (c.car_battery || c.heater || c.charger) ? `
      <div class="card stat">
        <span class="sub">Car</span>
        <div style="display:flex;gap:12px;align-items:center">
          ${batt !== null ? `<div class="ring" style="background:conic-gradient(var(--k-blue) 0 ${batt}%, var(--k-soft) ${batt}% 100%)"><div>${this._fmt(batt, 0)}%</div></div>` : ""}
          <div class="line">${plugLine ? `<b style="color:var(--k-ink)">${esc(plugLine)}</b><br>` : ""}${esc(carLine) || "No reading"}</div>
        </div>
        ${c.charger ? `<button class="act ${plug === "on" ? "stop" : "soft"}" data-do="charger" ${plug ? "" : "disabled"}>${plug === "on" ? "Turn charger off" : plug ? "Turn charger on" : "Charger is offline"}</button>` : ""}
        ${c.heater ? `<button class="act ${heaterOn ? "stop" : "heat"}" data-do="heater">${heaterBusy || (heaterOn ? "Stop heating" : "Heat car now")}</button>` : ""}
      </div>` : "";

    // Power
    const paid = this._num(c.price_paid), unit = this._unit(c.price_paid) || this._unit(c.price) || "c/kWh";
    const monthEnergy = this._num(c.price_month);
    const charges = typeof c.kwh_charges === "number" ? c.kwh_charges : null;
    const monthLine = monthEnergy === null ? "" : charges !== null
      ? `Month average ${this._fmt(monthEnergy + charges, 1)} c`
      : `Month average ${this._fmt(monthEnergy, 2)} c energy`;
    const month = this._num(c.energy_month), last = this._num(c.cost_last_month);
    // The card's big figure is what you pay, so the cheapest hour is given the same way when the charges are known
    const allIn = paid !== null && charges !== null ? charges : 0;
    const tip = cheapNow ? (cheapUntil >= 24 ? "Cheap for the rest of today" : `Cheap until ${hhmm(cheapUntil)}`)
      : cheapFrom !== null ? `Cheap from ${hhmm(cheapFrom)}`
      : look.low ? `Cheapest left: ${hhmm(look.low.hour)}, ${this._fmt(look.low.price + allIn, 1)} c${allIn ? "" : " spot"}`
      : "Now is as cheap as it gets today";
    const power = (c.price || c.price_paid) ? `
      <div class="card stat tap" data-do="tab" data-tab="power">
        <span class="sub">${paid !== null ? "A kWh now, all-in" : "Spot price now"}</span>
        <div class="big">${this._fmt(paid ?? priceNow, 1)}<span style="font-size:15px;font-weight:500"> ${esc(unit)}</span></div>
        ${monthLine ? `<div class="line" style="color:var(--k-ink)">${esc(monthLine)}</div>` : ""}
        <div class="line">${[paid !== null && priceNow !== null ? `spot ${this._fmt(priceNow, 2)}` : "", month !== null ? `${this._fmt(month, 0)} kWh this month` : "", last !== null ? `last month €${this._fmt(last, 0)}` : ""].filter(Boolean).join(" · ")}</div>
        ${prices.length && avg !== null ? `<div class="tip${cheapNow ? " cheap" : ""}">${esc(tip)}</div>` : ""}
      </div>` : "";

    // School
    let quietKids = true;
    const kidNames = [];
    const kids = (c.school || []).map((k) => {
      const s = this._st(k.summary);
      const name = s ? String(s.attributes.friendly_name || "").replace(/^Wilma\s+/i, "").split(" ")[0] : "";
      const count = parseInt(this._val(k.summary), 10);
      const lesson = (this._val(k.schedule) || "").replace(/^\S+\s+/, "");
      if (lesson || count !== 0) quietKids = false;
      kidNames.push([name || k.summary, k.summary]);
      const status = Number.isFinite(count) ? (count === 0 ? `<span class="st ok">Clear</span>` : `<span class="st warn-t">${count} to check</span>`) : "";
      return `<button class="kid" data-do="info" data-entity="${esc(k.summary)}"><span class="av">${esc(name.slice(0, 1) || "?")}</span>
        <span style="min-width:0"><span class="n" style="display:block">${esc(name || k.summary)}</span><span class="l" style="display:block">${esc(lesson || "No lessons listed")}</span></span>${status}</button>`;
    }).join("");

    // Dinner (Ruoka's dinner menu sensor)
    const dm = this._st(c.dinner);
    const menu = dm && Array.isArray(dm.attributes.days) ? dm.attributes.days : [];
    const tonight = menu.length ? menu[0].dish : this._val(c.dinner);
    const nextDays = menu.slice(1, 4).filter((d) => d && d.label && d.dish);  // evenings without a plan are left out
    const noDinner = !nextDays.length && !(menu.length ? menu[0].dish : c.dinner && this._val(c.dinner));
    // Each dish opens its saved recipe in the Food tab, or the meal plans when it has none
    const dishTap = (day) => `data-do="dish" data-recipe="${esc((day && day.recipe) || "")}"`;
    const food = noDinner && c.dinner ? `<button class="card food quiet" style="flex-direction:row" ${dishTap(null)}><span class="h">Dinner</span><span class="sub">Nothing planned${c.food_app ? ". Tap to plan" : ""}</span></button>` : c.dinner ? `<div class="card food">
        <button class="dishbtn" ${dishTap(menu[0])}>
          <span class="sub">Dinner tonight${menu[0] && menu[0].recipe && c.food_app ? " · tap for the recipe" : ""}</span>
          <span class="dish">${esc(tonight || "Nothing planned")}</span>
        </button>
        ${nextDays.length ? `<span class="days">${nextDays.map((d) => `<button class="day" ${dishTap(d)}><span>${esc(d.label)}</span><span>${esc(d.dish || "–")}</span></button>`).join("")}</span>` : ""}
      </div>` : "";

    // Each child's next practice and next game, from myclub
    const upcoming = nextEvents(this._games, now);
    const heads = ["game", "practice"].filter((kind) => upcoming.some((e) => e.kind === kind)).map((kind) => `${kind}s`).join(" and ");
    const games = upcoming.length ? `<div class="card games"><span class="sub">Next ${heads}</span>${upcoming.map((g) => {
      const [reply, tone] = REPLY[g.reply] || ["", ""];
      return `<button class="game" data-do="tab" data-tab="games"><span class="av">${esc(String(g.member || "?").slice(0, 1))}</span>
        <span class="g"><b>${esc(String(g.member || "").split(" ")[0])} · ${esc(gameDay(g.start, now, lang))}</b><span>${esc([g.name, g.venue].filter(Boolean).join(" · "))}</span></span>
        <span class="tag"><i class="${g.kind === "game" ? "match" : "training"}">${g.kind === "game" ? "Game" : "Practice"}</i><span class="${tone}">${esc(reply)}</span></span></button>`;
    }).join("")}</div>` : "";

    // Today's calendar: everything but the kids' games and practices
    let agenda = "";
    if ((c.calendars || []).length) {
      const read = this._agenda && this._agenda.day === dayStart().getTime() ? this._agenda : null;
      const events = read ? todayEvents(read.lists, now) : [];
      const missing = read && read.failed ? (read.failed === c.calendars.length ? "Your calendars could not be read." : "One or more calendars could not be read.") : "";
      const list = (some) => some.length ? `<ul>${some.map((e) => `<li class="${e.done ? "done" : ""}"><span class="when">${esc(e.time)}</span><span><b>${esc(e.title)}</b>${e.where ? `<span class="where">${esc(e.where)}</span>` : ""}</span></li>`).join("")}</ul>` : "";
      // From 20:00 tomorrow is what you want to know
      const tomorrow = now.getHours() >= 20 && read ? todayEvents(read.lists, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)) : null;
      agenda = `<div class="card agenda"><span class="sub">Today's calendar</span>
        ${list(events)}
        ${!read ? `<span class="note">Loading…</span>` : missing ? `<span class="note">${missing}</span>` : events.length ? "" : `<span class="note">Nothing today</span>`}
        ${tomorrow && !missing ? `<span class="sub next">Tomorrow</span>${list(tomorrow) || `<span class="note">Nothing tomorrow</span>`}` : ""}
      </div>`;
    }

    // Sous vide (shown only while the cooker runs; Ruoka controls it)
    let sv = "";
    if (c.sous_vide && this._val(c.sous_vide) === "on") {
      const water = this._num(c.sv_water), core = this._num(c.sv_core), prog = this._num(c.sv_progress);
      const left = this._val(c.sv_remaining);
      const leftUnit = this._unit(c.sv_remaining);
      const pct = prog === null ? null : Math.max(0, Math.min(100, prog));
      sv = `<button class="card stat sv" ${c.food_app ? `data-do="tab" data-tab="food"` : `data-do="info" data-entity="${esc(c.sous_vide)}"`}>
        <span class="sub">Sous vide cooking</span>
        <div class="big">${core !== null ? `${this._fmt(core)}°` : "–"}<span style="font-size:15px;font-weight:500"> core</span></div>
        <div class="line">${[water !== null ? `water ${this._fmt(water)}°` : "", left !== null ? `${esc(left)}${leftUnit ? " " + esc(leftUnit) : ""} left` : ""].filter(Boolean).join(" · ")}</div>
        ${pct !== null ? `<div class="meter" role="img" aria-label="Pasteurisation ${this._fmt(pct, 0)}%"><div style="width:${pct}%"></div></div><div class="line">${pct >= 100 ? "Pasteurised" : `Pasteurising ${this._fmt(pct, 0)}%`}</div>` : ""}
      </button>`;
    }

    // People
    const people = (c.people || []).map((p) => {
      const s = this._st(p);
      if (!s) return "";
      const where = s.state === "home" ? "Home" : s.state === "not_home" ? "Away" : s.state;
      const name = s.attributes.friendly_name || p;
      const pic = s.attributes.entity_picture ? `<img src="${esc(s.attributes.entity_picture)}" alt="">` : `<span class="av">${esc(String(name).slice(0, 1))}</span>`;
      return `<button class="person" data-do="info" data-entity="${esc(p)}">${pic}<span>${esc(name)}</span><span class="w">${esc(where)}</span></button>`;
    }).join("");

    const legend = [
      this._runs.length ? `<span><i style="background:var(--k-heat)"></i>Car heater ${this._runs.map((r) => hhmm(r[0])).join(", ")}</span>` : "",
      this._school ? `<span><i style="background:var(--k-school)"></i>School ${hhmm(this._school[0])}–${hhmm(this._school[1])}</span>` : "",
      c.lock_time && c.lock ? `<span><i style="background:var(--k-green)"></i>Auto-lock ${esc(c.lock_time)}</span>` : "",
      avg !== null ? `<span><i style="background:var(--k-cheap);outline:1px solid var(--k-line)"></i>Below average price</span>` : "",
    ].join("");

    return `<div class="page${agenda ? games ? "" : " no-games" : " no-today"}${full ? " has-full" : ""}${cams ? " has-cams" : ""}">
      <div class="hero"><div><div class="date">${esc(date)} · ${hhmm(nowH)}</div><h1>${esc(h1.join(" "))}</h1></div><div class="wx">${wx}</div></div>
      ${c.lock || c.front_door || c.back_door ? `<button class="door ${door.cls}" data-do="door" aria-label="${esc([door.title, ...door.parts].join(", "))}">
        <span class="ic">${svg(door.icon, "#fff", 26)}</span>
        <span><span class="t" style="display:block">${esc(door.title)}</span><span class="s" style="display:block">${esc(door.parts.join(" · "))}</span></span>
        ${bat !== null ? `<span class="bat">Battery ${this._fmt(bat, 0)}%</span>` : ""}</button>` : ""}
      ${full}
      ${cams}
      ${car || power || sv ? `<div class="mini">${car}${power}${sv}</div>` : ""}
      ${agenda}
      <div class="card chart">
        <div class="row"><span class="h">Today at home</span><span class="sub">${prices.length ? `Spot ${esc(this._unit(c.price) || "c/kWh")}${avg !== null ? ` · average ${this._fmt(avg, 2)}` : ""}` : "No price data"}</span></div>
        <div class="plot" id="plot"></div>
        <div class="legend">${legend}</div>
      </div>
      ${games}
      ${food}
      ${kids && quietKids ? `<div class="card school quiet" style="flex-direction:row"><span><span class="h" style="display:block">School</span><span class="sub">No lessons, all clear</span></span>
        <span class="names">${kidNames.map(([name, id]) => `<button data-do="info" data-entity="${esc(id)}" aria-label="${esc(name)}"><span class="av">${esc(name.slice(0, 1))}</span></button>`).join("")}</span></div>`
        : kids ? `<div class="card school"><span class="h">School</span><div class="kids">${kids}</div></div>` : ""}
      ${people ? `<div class="card people"><span class="sub">Who's home</span>${people}</div>` : ""}
    </div>`;
  }

  _watchPlot() {
    const host = this.shadowRoot.getElementById("plot");
    if (!host) return;
    if (this._ro) this._ro.disconnect();
    this._ro = new ResizeObserver(() => this._drawPlot());
    this._ro.observe(host);
    this._drawPlot();
  }

  _drawPlot() {
    const host = this.shadowRoot.getElementById("plot");
    if (!host) return;
    const W = host.clientWidth, H = host.clientHeight;
    if (!W || !H) return;
    const c = this._cfg, prices = this._prices();
    const lane = 12, bottom = 20, lanes = 2;
    const plotH = H - bottom - lanes * lane - 10;
    const X = (h) => (Math.max(0, Math.min(24, h)) / 24) * W;
    const nowH = hourOf(new Date());
    let body = "";
    if (prices.length) {
      const step = 24 / prices.length;
      const lo = Math.min(0, ...prices), hi = Math.max(0, ...prices);  // from zero, so a small change looks small
      const span = Math.max(0.5, hi - lo);
      const Y = (v) => 14 + (1 - (v - lo) / span) * (plotH - 14 - (lo < 0 ? 6 : 0));
      const zero = Y(0).toFixed(1);
      const avg = this._num(c.price_average) ?? prices.reduce((a, b) => a + b, 0) / prices.length;
      prices.forEach((v, i) => {
        if (v < avg) body += `<rect x="${X(i * step).toFixed(1)}" y="0" width="${(X(step) + 0.6).toFixed(1)}" height="${plotH}" fill="var(--k-cheap)"/>`;
      });
      const ay = Y(avg);
      if (ay > 0 && ay < plotH) body += `<line x1="0" y1="${ay}" x2="${W}" y2="${ay}" stroke="var(--k-muted)" stroke-opacity=".5" stroke-dasharray="3 4"/>`;
      let d = "";
      prices.forEach((v, i) => { d += `${i ? "L" : "M"}${X(i * step).toFixed(1)} ${Y(v).toFixed(1)}L${X((i + 1) * step).toFixed(1)} ${Y(v).toFixed(1)}`; });
      body += `<path d="${d}L${W} ${zero}L0 ${zero}Z" fill="var(--k-price)" fill-opacity=".14"/>`;
      body += `<line x1="0" y1="${zero}" x2="${W}" y2="${zero}" stroke="var(--k-muted)" stroke-opacity=".5"/>`;
      body += `<path d="${d}" fill="none" stroke="var(--k-price)" stroke-width="2.5" stroke-linejoin="round"/>`;
      const iNow = Math.min(prices.length - 1, Math.floor(nowH / step));
      const nx = X(nowH), ny = Y(prices[iNow]);
      body += `<line x1="${nx}" y1="0" x2="${nx}" y2="${plotH + lanes * lane + 6}" stroke="var(--k-ink)" stroke-width="1.5"/>`;
      body += `<circle cx="${nx}" cy="${ny}" r="5" fill="var(--k-ink)"/>`;
      const label = `${this._fmt(prices[iNow], 2)} now`;
      const lx = nx > W - 90 ? nx - 8 : nx + 8;
      body += `<text x="${lx}" y="${Math.max(14, ny - 10)}" fill="var(--k-ink)" font-weight="600" text-anchor="${nx > W - 90 ? "end" : "start"}">${esc(label)}</text>`;
      const iMax = prices.indexOf(hi);
      const px = X((iMax + 0.5) * step);
      if (Math.abs(px - nx) > 80) body += `<text x="${Math.min(W - 4, Math.max(4, px))}" y="10" fill="var(--k-price)" text-anchor="middle">${esc(this._fmt(hi, 2))} peak</text>`;
    }
    const y1 = plotH + 6, y2 = y1 + lane;
    this._runs.forEach((r) => {
      body += `<rect x="${X(r[0])}" y="${y1}" width="${Math.max(4, X(r[1]) - X(r[0]))}" height="7" rx="3.5" fill="var(--k-heat)"/>`;
    });
    if (this._school) body += `<rect x="${X(this._school[0])}" y="${y2}" width="${Math.max(4, X(this._school[1]) - X(this._school[0]))}" height="7" rx="3.5" fill="var(--k-school)"/>`;
    if (c.lock && c.lock_time) {
      const [lh, lm] = c.lock_time.split(":").map(Number);
      body += `<circle cx="${X(lh + lm / 60)}" cy="${y1 + 3.5}" r="5" fill="var(--k-green)"/>`;
    }
    const ticks = W < 420 ? [0, 6, 12, 18] : [0, 3, 6, 9, 12, 15, 18, 21];
    ticks.forEach((t) => { body += `<text x="${X(t)}" y="${H - 4}" fill="var(--k-muted)" text-anchor="${t === 0 ? "start" : "middle"}">${pad(t)}</text>`; });
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Today's electricity price with the car heater runs, school day and nightly lock">${body}</svg>`;
  }
}

if (!customElements.get("koti-panel")) customElements.define("koti-panel", KotiPanel);
