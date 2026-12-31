"""The House tab: a private file, handed out only to people who are signed in."""
from __future__ import annotations

import re
from pathlib import Path

import pytest

from custom_components.koti import house, panel

SCRIPT = (Path(panel.__file__).parent / "www" / "koti-panel.js").read_text(encoding="utf-8")
PAGE = "<!DOCTYPE html><title>Home</title><p>Öljy</p>"


@pytest.fixture
async def ws(hass, house_folder, entry, hass_ws_client):
    assert await hass.config_entries.async_setup(entry.entry_id)
    return await hass_ws_client(hass)


@pytest.fixture
def house_folder(hass, tmp_path):
    hass.config.config_dir = str(tmp_path)
    return tmp_path


async def ask(ws, **msg):
    await ws.send_json_auto_id(msg)
    return await ws.receive_json()


async def test_no_file_yet(ws):
    assert (await ask(ws, type="koti/house"))["result"] == {"html": None}


async def test_a_stored_page_comes_back_unchanged(ws, house_folder):
    assert (await ask(ws, type="koti/house/set", html=PAGE))["success"]
    assert (house_folder / house.HOUSE_FILE).read_text(encoding="utf-8") == PAGE
    assert (await ask(ws, type="koti/house"))["result"] == {"html": PAGE}


@pytest.mark.parametrize("html", ["", "hello", " " + PAGE, "<script>1</script>" + PAGE, PAGE + "x" * house.MAX_LENGTH])
async def test_anything_else_is_refused_and_the_old_page_stays(ws, html):
    await ask(ws, type="koti/house/set", html=PAGE)
    answer = await ask(ws, type="koti/house/set", html=html)
    assert not answer["success"] and answer["error"]["code"] == "invalid_format"
    assert (await ask(ws, type="koti/house"))["result"] == {"html": PAGE}


async def test_only_an_admin_may_change_it(ws, hass_admin_user, house_folder):
    hass_admin_user.groups = []
    answer = await ask(ws, type="koti/house/set", html=PAGE)
    assert not answer["success"] and answer["error"]["code"] == "unauthorized"
    assert not (house_folder / house.HOUSE_FILE).exists()


def test_the_frame_is_sealed():
    """Its own origin, no network, and its rules come before anything in the file."""
    assert SCRIPT.count('setAttribute("sandbox"') == 1 and '"sandbox", "allow-scripts")' in SCRIPT
    rules = re.search(r'const rules = "([^"]+)"', SCRIPT).group(1)
    assert "default-src 'none'" in rules and "http" not in rules and "connect-src" not in rules
    assert '<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="${rules}">' in SCRIPT


def part(start, end):
    return SCRIPT[SCRIPT.index(start):SCRIPT.index(end)]


def test_the_frame_only_sends_messages():
    says = part("async _houseSays(", "/* What the house page may have done")
    assert "ev.source === frame.contentWindow" in SCRIPT
    assert "_call(" not in says and "callService" not in says and "callWS" not in says
    assert re.findall(r'type: "([^"]+)"', says) == ["render_template"]


def test_the_house_switches_only_chosen_lights_and_asks_before_unlocking():
    does = part("_houseDo(house, msg, tell) {", "_sure(question, yes, then, tell = () => {}) {")
    assert "filter((id) => mine.has(id))" in does and "this._cfg.house_controls" in does
    assert '["light", "switch"].forEach((domain)' in does
    # opening the door and starting the heater happen only inside the question's answer
    assert does.count("this._askUnlock(tell)") == 1 and does.count("this._askHeater(tell)") == 1
    assert '"unlock"' not in does and "unlock_script" not in does and "cfg.heater, " not in does
    ask = part("_askUnlock(tell) {", "_heaterTap() {")
    for block in ask.split("this._sure(")[1:]:
        question, answer = block.split("() => {", 1)
        assert "_call(" not in question and "_call(" in answer
    assert ask.split("this._sure(")[0].count("_call(") == 0


def test_only_the_question_unlocks_and_starts_the_heater():
    ask = part("_askUnlock(tell) {", "_heaterTap() {")
    rest = SCRIPT.replace(ask, "")
    assert '"unlock"' not in rest.split("/* ---------- actions")[1].split("/* ---------- drawing")[0]
    assert "this._cfg.unlock_script" in ask and "this._cfg.unlock_script" not in rest
    assert '"turn_on", this._cfg.heater' in ask and '"turn_on", sw' not in rest
    # the second half of a double tap must not press yes
    assert "Date.now() - opened > 400" in part("_sure(question, yes, then, tell = () => {}) {", "_houseFull() {")


async def test_only_lights_and_switches_can_be_chosen(hass, house_folder, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, "house_controls": ["light.hall", "light.hall", "switch.lanterns", "lock.front", "light.a;b"],
    })
    assert await hass.config_entries.async_setup(entry.entry_id)
    assert add.await_args.kwargs["config"]["house_controls"] == ["light.hall", "switch.lanterns"]


async def test_only_room_heating_can_be_chosen_for_heating(hass, house_folder, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, "house_heating": ["climate.hall", "climate.hall", "switch.pump", "climate.a;b"],
    })
    assert await hass.config_entries.async_setup(entry.entry_id)
    assert add.await_args.kwargs["config"]["house_heating"] == ["climate.hall"]


def test_the_house_sets_only_chosen_rooms_and_only_three_settings():
    does = part('msg.what === "heating"', 'msg.what === "lights"')
    assert 'includes(msg.id)' in does and "this._cfg.house_heating" in does
    assert '["eco", "home", "boost"].find((m) => m === msg.mode)' in does
    assert does.count("_call(") == 1 and '"set_preset_mode"' in does


def test_koti_opens_on_the_house_and_on_today_without_one():
    first = part("async _openFirst() {", "/* ---------- tabs showing the other apps")
    assert 'this._showTab("house")' in first and 'this._showTab("today")' in first


def test_the_door_can_be_locked_again_from_the_house_tab():
    """Only the Today page clears a finished lock command, so the House tab does it too."""
    does = part("_houseDo(house, msg, tell) {", "_sure(question, yes, then, tell = () => {}) {")
    assert "st === this._pending.want) this._pending = null" in does


def test_a_past_day_is_only_read_and_goes_through_the_filter():
    past = part("async _housePast(", "_sure(question, yes, then, tell = () => {}) {")
    assert "_call(" not in past and "callService" not in past
    assert re.findall(r'type: "([^"]+)"', past) == ["history/history_during_period", "recorder/statistics_during_period"]
    assert "pastAsk(msg, this._hass.states)" in past
    # nothing the page names is used except through the filter
    assert "msg.states" not in past and "msg.means" not in past and "msg.attributes" not in past


def test_only_a_house_that_asks_gets_the_whole_phone_screen():
    """An older house file has no pull-up panel: its buttons would end up under the tabs."""
    full = part("_houseFull() {", "/* The drawing stops while another tab is open")
    assert "house && house.full && this._narrow && this._tab === \"house\"" in full
    assert SCRIPT.count("house.full = true") == 1 and 'msg.koti === "full"' in SCRIPT


async def test_the_hoover_reaches_the_page_only_with_scripts_that_were_chosen(hass, house_folder, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, "robot": "vacuum.robo",
        "robot_scripts": ["script.clean_kitchen", "script.clean_kitchen", "lock.front", "script.a;b"],
    })
    assert await hass.config_entries.async_setup(entry.entry_id)
    config = add.await_args.kwargs["config"]
    assert (config["robot"], config["robot_scripts"]) == ("vacuum.robo", ["script.clean_kitchen"])
    assert "robot_rooms_script" not in config


def test_the_house_runs_only_chosen_cleaning_scripts():
    does = part('msg.what === "robot"', 'msg.what === "heating"')
    assert "runs.every((id) => (this._cfg.robot_scripts || []).includes(id))" in does
    assert '["pause", "start", "home"].find((g) => g === msg.go)' in does
    assert does.index("runs.every(") < does.index('"turn_on", many') < does.index('"turn_on", msg.run')
