# Koti: home hub

A Home Assistant integration that adds a **Koti** page to the sidebar: one place for the
things you check every day. It is built the same way as the Heating (Thermo) and Optima
(Eberspächer) pages: a front-end panel inside Home Assistant, plus a home-screen web app
for the phone.

![icon](custom_components/koti/brand/icon.png)

## What the page shows

Koti opens on the **House** tab. If there is no house file yet, it opens on **Today**.

**Today**
- A headline that says how things are: "Home is secure. Power is cheap until 14:15."
- Outdoor and indoor temperature.
- **Front door**: locked or not, back door, lock battery. Tap to unlock: Koti asks first (it runs your
  timed-unlock script if you chose one), tap once to lock. A door sensor that stops reporting
  is shown as offline, and the page then never says the home is secure.
- **Needs emptying**: the dishwasher or washing machine, once a run has finished, with the time. The dishwasher's
  message goes away when its door is opened; the washing machine's when someone taps Emptied (an `input_button`
  helper, so it goes away on every phone) or when its next run starts. It is read from the last three days of history.
- **Cameras**: the newest picture from the front and the back, and Take snapshots. A script of yours takes the
  pictures into the media folder and writes `koti/front.jpg|2026-12-30T11:10:05+02:00|motion` in a text helper for each
  camera (`motion` or `taken`). After motion the front picture also pops up on every tab for ten minutes.
- **Today at home**: a timeline of today's spot price, from zero, with the hours below the month's average
  shaded, the car heater runs, the school day and the nightly auto-lock time.
- **Car**: battery, electric range, fuel, cost this month, and Heat car now (asks first) / Stop heating.
- **Power**: (tap it to open the Power tab) what you pay now, spot price, kWh this month, last month's cost, and how long
  power stays cheap, when it gets cheap, or the cheapest time left today.
- **School**: each child's next lesson and how many Wilma items need a look. Tap a child for
  the details.
- **Today's calendar**: today's entries from the calendars you choose, all-day ones first. Games and practices
  from myclub are left out, as they have their own card. Everyone who can open Koti sees this card.
  From 20:00 it shows tomorrow too.
- **Next games and practices**: each child's next practice and next game, labelled as such, from myclub
  (needs the maiklubi app's Games page).
- **Dinner tonight** and the planned dishes of the next three evenings, from the Ruoka app's dinner menu.
- Dinner and School shrink to one line when there is nothing to show.
- **Sous vide**, only while the cooker runs: core and water temperature, time left and
  pasteurisation progress. It is read-only; Ruoka and its automations run the cook.
- **Who's home**.

**Power** charts your electricity in 15-minute steps, one day at a time. Step between days
with the arrows (or swipe at full zoom), pinch or scroll to zoom in to two hours, and tap a
bar for its kWh and kW. Bars are green when the price is below that month's average, the same rule as on Today. If you choose big
appliances in the options (power sensors; "counts as running above" is 300 W by default), a
lane under the chart shows a dot where each one started and a line for how long it ran, and the
bar details say what was "on at the same time". It never says an appliance caused the usage.
- It needs the readings from your **Helen Energy** fork (2.5.0 or newer) and/or **Tampere
  Sähkö** (0.3.0 or newer). Each adds one read-only command to Home Assistant; Koti merges the
  two and prefers Tampere Sähkö for the freshest hours. If neither answers, the tab says which
  integration to update.
- The meter reported hourly until 15 December 2026. Earlier days are drawn as flat hatched
  bars (one value per hour). Today's newest hours are hatched and labelled "Waiting for meter
  data", because the meter data arrives about 6 to 9 hours late.
- To fetch older quarter-hours once, call `helen_energy.fetch_quarter_data` with `days: 60`.
  Days before 15 December still come out hourly only.
- Try the tab without Home Assistant: run `python3 -m http.server` in this folder and open
  `/dev/power-demo.html` (add `?dark=1` for dark).

**House** shows a 3D model of your own home, with its lights, doors, car and weather live. The
model is one HTML file of your own (up to 3 MB) and is not part of this repository: an admin
chooses it in the tab, and it is stored in your configuration folder as `koti_house.html`. The file must
start with `<!DOCTYPE html>` and carry everything it needs, since it gets no network access.
It sends `{koti: "ask", template}` to its parent once and receives `{koti: "data", result}`
each time the template's result changes, and `{koti: "show", on}` when the tab is shown or hidden.

The page can switch the lights and switches you choose in the options, lock and unlock the door and
run the car heater and the car charger, and set the rooms you choose to Eco, Normal or Boost, by sending `{koti: "do", what: "lights", ids, on}`, `{koti: "do", what: "door", on}`
`{koti: "do", what: "heater", on}`, `{koti: "do", what: "charger", on}`
or `{koti: "do", what: "heating", id, mode}` (mode is `eco`, `home` or `boost`, one of the room's own presets; Koti does not
end a boost, that is up to your heating). `{koti: "do", what: "robot", run: "script.x"}` runs a cleaning script chosen in the options and
`{koti: "do", what: "robot", go}` pauses, starts or sends home the chosen hoover (`pause`, `start`, `home`). Koti sends
`{koti: "robot", rooms: [{id, name}], many}` with the chosen scripts. When `many` is true (a script for several rooms is chosen),
the page may send `{koti: "do", what: "robot", runs: ["script.x", "script.y"]}`: Koti runs that one script with the
ticked scripts as `rooms`, and turns it off if the hoover is sent home. When a charger is chosen, Koti
sends `{koti: "charger", state, watts}` each time it changes. When dishwasher buttons are chosen, Koti sends
`{koti: "dishwasher", can, options}`, and the page may send `{koti: "do", what: "dishwasher", go}` (`start`, `stop`, `on`, `program` with `program` set to one of the list's options, or `option` with `option` set to one of the chosen wash option switches and `on` true or false).
Starting and stopping ask you first.

When speakers or a TV are chosen, Koti sends `{koti: "media", players, tv, remote}` and `{koti: "art", id, data}`.
The page may send `{koti: "do", what: "media", id, go}` (`playpause`, `next`, `previous`, `louder`, `quieter`,
`browse` with an optional `content_id`, `search` with a `query` for artists and albums on a speaker whose player entry
says `search`, or `choose` with a `content_id` Koti listed) and
`{koti: "do", what: "remote", key}` for the TV's arrows, select, menu, home, playback, volume, on and off. Koti checks each one, and unlocking, starting the heater and
switching more than 8 lights ask you first. `{koti: "undo"}` comes back when nothing was done.

A house file with its own pull-up panel can send `{koti: "full"}`. On a phone it then gets the whole screen, and
`{koti: "inset", bottom}` says how many pixels at the bottom the tabs cover.

The page can also replay a past day. It sends `{koti: "past", id, from, to, states, attributes, means}`: times in
milliseconds (at most 26 hours apart), a list of entities, `{entity: [attribute names]}` for the few that need them, and
a list of meters to get as 5-minute averages. Koti answers `{koti: "past", id, wait: true}` at once, then
`{koti: "past", id, states, means, charger}` with rows of `[time, state, attributes]`, or `{koti: "past", id, error: true}`.
It only reads, and it never hands over motion, occupancy or presence sensors. How far back it goes is
how long your Home Assistant keeps history.

**Food** shows Ruoka's own Recipes page (meal plans, recipes, sous vide), opened the way
Home Assistant opens any app page. Like every app page it needs an admin login.

**Heating**, **Car** and **Games** tabs show the Thermo, Eberspächer and maiklubi pages
themselves, loaded from Home Assistant, so they keep working on their own too. If Heating or
Car is not installed, its tab says so; Games appears only when its page exists.

On a phone the tabs sit at the bottom. A page you have opened stays as you left it.

The look comes from `www/home.css`. The other apps serve identical copies: change it here
first, copy it to thermo, Eberspacher, myclub and mcp-ruoka, and update the checksum in each
repo's tests.

Light and dark follow your Home Assistant theme. On a wide screen the page uses three
columns; on a phone it is one column with the timeline near the top.

## Security

The page runs inside Home Assistant's own page with your normal login. It has no server,
port or password of its own. It is handed only the entities you choose, and the only
actions it can take are: lock and unlock the chosen lock, run the chosen unlock script, and
turn the chosen car heater and car charger switches on or off, and turn the lights and switches chosen for the House
tab on or off, and run the cleaning scripts chosen for the robot hoover (and start or stop the script for several rooms) or pause it and send it home, press the chosen "washing machine emptied" button, press the chosen dishwasher start and stop buttons and switch the dishwasher on, choose its programme and switch its chosen wash options, play music on the chosen speakers and steer the chosen TV, and run the chosen camera script. Pictures are shown
through Home Assistant's own signed links, for people who are logged in. The sous vide cooker is only shown. The Food
tab asks the Supervisor for the chosen app's ingress page and nothing else. The House tab runs
your file in a sandboxed frame with no network access: it can read states through one template, read one past day of history at a time
(never motion sensors) and ask Koti to switch only the lights and switches chosen in the options, the door, the heater and the charger.
Unlocking and starting the heater need a tap on Koti's own question, outside the frame. Only an admin can add or change the file.

## Install

Either:

- **Marketplace:** add `https://github.com/Jameshooper/koti-home` as a custom repository
  (category *Integration*), install **Koti home hub**,
  and restart Home Assistant; or
- **By hand:** copy `custom_components/koti` into `/config/custom_components/` and restart.

Then *Settings › Devices & services › Add integration › Koti home hub* and choose what to
show. Everything is optional. For example:

| Field | Entity |
|---|---|
| Front door lock | `lock.front_door` |
| Timed unlock script | `script.unlock_front_door` |
| Front / back door sensor | `binary_sensor.front_door` / `binary_sensor.back_door` |
| Lock battery | `sensor.front_door_lock_battery` |
| Outdoor / indoor | `sensor.netatmo_outdoor_temperature` / `sensor.average_indoor_temperature` |
| Spot price / monthly average | `sensor.nordpool_kwh_fi_eur_3_10_0255` / `sensor.nordpool_month_average` |
| Price you pay now | `sensor.valtti_effective_price` |
| Used this month / last month cost | `sensor.helen_this_month_consumption` / `sensor.helen_last_month_total` |
| Car heater switch / status | `switch.optima_heating` / `sensor.optima_status` |
| Car charger switch / power | `switch.car_charger` / `sensor.car_charger_power` |
| Car battery / fuel / range / cost | `sensor.optima_battery_level_last_known` / `sensor.optima_fuel_level_last_known` / `sensor.optima_estimated_ev_range` / `sensor.optima_monthly_cost` |
| School | the three `sensor.wilma_*_summary` sensors |
| Today's calendar | `calendar.family`, `calendar.birthdays` |
| Dinner menu | `sensor.ruoka_dinner_menu` |
| Sous vide switch / water / core | `switch.isv_100w2_0_sous_vide_running` / `sensor.isv_100w2_0_sous_vide_water_temperature` / `sensor.meater_internal` |
| Pasteurisation progress / time left | `sensor.pasteurisation_kill_progress` / `sensor.pasteurisation_hold_remaining` |
| Dishwasher status / door | `sensor.dishwasher_operation_state` / `binary_sensor.dishwasher_door` |
| Washing machine status / emptied | `sensor.washer_current_status` / `input_button.washing_machine_emptied` |
| Camera script / pictures | `script.koti_camera_pictures` / `input_text.front_picture`, `input_text.back_picture` |
| Food tab app | `31ab0dc4_ruoka` |

## On the phone (home-screen app)

Open `https://<your-home-assistant>/koti_static/app.html` in Safari, tap **Share › Add to
Home Screen**. The **Koti** icon then opens straight to the page.

## Development

```
pip install -r requirements_test.txt
pytest
node --test tests/js/*.test.mjs   # the Power tab's data logic (Node 22)
```

The page is `custom_components/koti/www/koti-panel.js`, plain JavaScript with no build step;
the Power tab is `power-view.js` (drawing) and `power-data.js` (logic).
Bump `version` in `manifest.json` with each change so phones load the new page.
