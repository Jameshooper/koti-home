"""The sidebar page: what it is given, what it may call, and when it is shown."""
from __future__ import annotations

import hashlib
import re
from pathlib import Path

from custom_components.koti import panel
from custom_components.koti.const import (
    CONF_DINNER, CONF_FOOD_APP, CONF_HEATER, CONF_LOCK, CONF_LOCK_TIME, CONF_PANEL_ENABLED, CONF_PEOPLE,
    CONF_SCHOOL, CONF_SOUS_VIDE, CONF_UNLOCK_SCRIPT,
)

WWW = Path(panel.__file__).parent / "www"
SCRIPT = (WWW / "koti-panel.js").read_text(encoding="utf-8")


async def setup(hass, entry):
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def test_panel_is_added_with_only_the_chosen_entities(hass, house, entry, frontend):
    add, _ = frontend
    await setup(hass, entry)
    add.assert_awaited_once()
    kwargs = add.await_args.kwargs
    assert kwargs["frontend_url_path"] == "koti"
    assert kwargs["webcomponent_name"] == "koti-panel"
    assert kwargs["module_url"].startswith("/koti_static/koti-panel.js?v=")
    assert kwargs["require_admin"] is False
    assert kwargs["config"] == {
        "tabs": {"heating": "thermo", "car": "eberspaecher", "games": "games"},
        "outdoor": "sensor.outdoor", "price": "sensor.nordpool",
        "lock": "lock.front", "heater": "switch.optima_heating",
        "people": ["person.adult_one"], "lock_time": "21:00",
        "school": [{"summary": "sensor.wilma_first_child_summary", "schedule": "sensor.wilma_first_child_schedule",
                    "calendar": "calendar.wilma_first_child_timetable"}],
    }


async def test_bad_ids_and_values_are_dropped(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        CONF_LOCK: "switch.not_a_lock", CONF_HEATER: "lock.front", CONF_UNLOCK_SCRIPT: "script.x;y",
        CONF_PEOPLE: ["person.adult_one", "person.adult_one", "sensor.no"], CONF_LOCK_TIME: "25:00",
        CONF_SCHOOL: ["sensor.wilma_first_child_summary", "sensor.something_else"],
    })
    await setup(hass, entry)
    config = add.await_args.kwargs["config"]
    assert "lock" not in config and "heater" not in config and "unlock_script" not in config
    assert "lock_time" not in config
    assert config["people"] == ["person.adult_one"]
    assert [k["summary"] for k in config["school"]] == ["sensor.wilma_first_child_summary"]


async def test_relock_script_reaches_the_page(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={**entry.options, "relock_script": "script.relock_front_door"})
    await setup(hass, entry)
    assert add.await_args.kwargs["config"]["relock_script"] == "script.relock_front_door"


async def test_price_month_and_charges_reach_the_page(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, "price_month_sensor": "sensor.helen_month", "kwh_charges": 6.51,
    })
    await setup(hass, entry)
    config = add.await_args.kwargs["config"]
    assert config["price_month"] == "sensor.helen_month"
    assert config["kwh_charges"] == 6.51


async def test_bad_charges_are_dropped(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={**entry.options, "kwh_charges": "6.51; drop"})
    await setup(hass, entry)
    assert "kwh_charges" not in add.await_args.kwargs["config"]


async def test_food_settings_reach_the_page(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, CONF_DINNER: "sensor.ruoka_dinner_menu", CONF_SOUS_VIDE: "switch.sv_running",
        CONF_FOOD_APP: "31ab0dc4_ruoka",
    })
    await setup(hass, entry)
    config = add.await_args.kwargs["config"]
    assert config["dinner"] == "sensor.ruoka_dinner_menu"
    assert config["sous_vide"] == "switch.sv_running"
    assert config["food_app"] == "31ab0dc4_ruoka"


async def test_a_bad_food_app_is_dropped(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_FOOD_APP: "../core/api"})
    await setup(hass, entry)
    assert "food_app" not in add.await_args.kwargs["config"]


async def test_works_without_the_front_end(hass, house, entry):
    await setup(hass, entry)
    assert entry.state.name == "LOADED"


async def test_panel_can_be_turned_off_and_is_removed_on_unload(hass, house, entry, frontend):
    add, remove = frontend
    await setup(hass, entry)
    hass.data["frontend_panels"]["koti"] = object()
    hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_PANEL_ENABLED: False})
    await hass.async_block_till_done()
    remove.assert_called()
    assert add.await_count == 1
    assert await hass.config_entries.async_unload(entry.entry_id)


def test_script_only_calls_its_allowed_services():
    """The page may only lock/unlock the lock, run the unlock script, switch the heater and charger,
    choose a dishwasher programme from its list,
    play music on the chosen speakers, steer the chosen TV, and switch the lights and set the heating chosen for the House tab."""
    assert SCRIPT.count("callService(") == 1
    calls = re.findall(r'this\._call\(([^;]*)\);', SCRIPT)
    assert sorted(calls) == sorted([
        '"script", "turn_on", this._cfg.unlock_script',
        '"script", "turn_on", this._cfg.relock_script',
        '"lock", "unlock", this._cfg.lock',
        '"lock", "lock", lock',
        '"select", "select_option", list, { option: msg.program }',
        '"media_player", order, id',
        '"media_player", "play_media", id, { media_content_id: msg.content_id, media_content_type: item.type }',
        '"remote", "send_command", id, { command: key }',
        '"remote", `turn_${msg.key}`, id',
        '"switch", "turn_off", sw',
        '"switch", "turn_on", this._cfg.heater',
        '"switch", this._val(plug) === "on" ? "turn_off" : "turn_on", plug',
        'domain, msg.on === true ? "turn_on" : "turn_off", some',
        '"climate", "set_preset_mode", msg.id, { preset_mode: msg.mode }',
        '"vacuum", order, this._cfg.robot',
        '"script", "turn_on", msg.run',
        '"script", "turn_off", many',
        '"script", "turn_on", many, { variables: { rooms: runs } }',
        '"input_button", "press", this._cfg.washer_emptied',
        '"switch", "turn_on", power',
        '"switch", msg.on === true ? "turn_on" : "turn_off", msg.option',
        '"button", "press", press',
        '"script", "turn_on", this._cfg.camera_script',
    ]), calls
    assert "const lock = this._cfg.lock;" in SCRIPT and "const sw = this._cfg.heater;" in SCRIPT
    assert "const plug = this._cfg.charger;" in SCRIPT
    # The sous vide cooker is only shown: nothing here switches it.
    assert "c.sous_vide" in SCRIPT and not re.search(r"_call\([^)]*sous_vide", SCRIPT)


def test_food_tab_only_asks_the_supervisor_for_the_app_page():
    """The Food tab reads the app's info and opens an ingress session, nothing else."""
    endpoints = re.findall(r"sup\(([^,)]+)", SCRIPT)
    assert sorted(endpoints) == sorted(['`/addons/${slug}/info`', '"/ingress/session"', '"/ingress/validate_session"', '"/ingress/session"']), endpoints
    assert 'info.ingress_url.startsWith("/api/hassio_ingress/")' in SCRIPT


def test_page_text_is_escaped():
    """Names and pictures from Home Assistant reach the HTML only through esc()."""
    for line in SCRIPT.splitlines():
        if "${" in line and ("friendly_name" in line or "entity_picture" in line or "name}" in line):
            assert "esc(" in line, line


async def test_power_devices_are_validated_and_deduplicated(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options,
        "power_devices": ["sensor.dishwasher_power", "sensor.dishwasher_power", "light.x", "bad", "sensor.oven_power"],
    })
    await setup(hass, entry)
    assert add.await_args.kwargs["config"]["power_devices"] == ["sensor.dishwasher_power", "sensor.oven_power"]


async def test_power_on_watts_is_clamped_to_50_5000(hass, house, entry, frontend):
    add, _ = frontend
    for given, expected in ((10, 50), (300, 300), (99999, 5000), (450.7, 451)):
        hass.config_entries.async_update_entry(entry, options={**entry.options, "power_on_watts": given})
        await setup(hass, entry) if given == 10 else await hass.async_block_till_done()
        assert add.await_args.kwargs["config"]["power_on_watts"] == expected, given
    hass.config_entries.async_update_entry(entry, options={**entry.options, "power_on_watts": "300; drop"})
    await hass.async_block_till_done()
    assert "power_on_watts" not in add.await_args.kwargs["config"]


async def test_power_keys_are_absent_when_not_set(hass, house, entry, frontend):
    add, _ = frontend
    await setup(hass, entry)
    config = add.await_args.kwargs["config"]
    assert "power_devices" not in config and "power_on_watts" not in config


POWER = (WWW / "power-view.js").read_text(encoding="utf-8")
ALLOWED_WS = {
    "get_panels", "supervisor/api", "history/history_during_period", "recorder/statistics_during_period",
    "helen_energy/intervals", "tampere_sahko/intervals", "maiklubi_mcp/schedule",
    "koti/house", "koti/house/set", "render_template", "media_source/resolve_media",
    "media_player/browse_media", "media_player/search_media",  # the chosen speakers' own library, for the House tab
}


def test_power_tab_is_in_the_page():
    assert 'power: "Power"' in SCRIPT and 'data-tab="${key}"' in SCRIPT
    assert 'import(new URL("./power-view.js" + new URL(import.meta.url).search, import.meta.url))' in SCRIPT
    assert 'from "./power-data.js"' in POWER


def test_page_calls_only_allowed_websocket_types():
    types = set(re.findall(r'type:\s*"([^"]+)"', SCRIPT + POWER))
    assert types <= ALLOWED_WS, types - ALLOWED_WS
    assert {"helen_energy/intervals", "tampere_sahko/intervals"} <= types


def test_power_view_has_no_service_calls():
    assert "callService" not in POWER and "_call(" not in POWER
    assert "caused" not in POWER and "On at the same time" in POWER


def test_today_power_card_opens_the_power_tab():
    assert 'class="card stat tap" data-do="tab" data-tab="power"' in SCRIPT


async def test_power_on_watts_ignores_nan_and_infinity(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={**entry.options, "power_on_watts": float("nan")})
    await setup(hass, entry)
    assert "power_on_watts" not in add.await_args.kwargs["config"]
    hass.config_entries.async_update_entry(entry, options={**entry.options, "power_on_watts": float("inf")})
    await hass.async_block_till_done()
    assert add.await_args.kwargs["config"]["power_on_watts"] == 5000


HOME_CSS = WWW / "home.css"
# home.css is shared: the same file is in thermo, Eberspacher, myclub and mcp-ruoka. Change it
# here first, copy it to them, and update this checksum in all five.
HOME_CSS_SHA256 = "34938ac61c3ca35154151a8bdaf5f1ec7c86387cfbc06828973e93fff4cc8a4b"


def test_the_shared_style_is_the_agreed_copy():
    assert hashlib.sha256(HOME_CSS.read_bytes()).hexdigest() == HOME_CSS_SHA256


def test_failed_commands_are_reported_and_heating_is_asked_first():
    call = SCRIPT[SCRIPT.index("async _call("):SCRIPT.index("_say(text)")]
    assert "catch (err)" in call and "this._say(" in call
    heater = SCRIPT[SCRIPT.index("_heaterTap() {"):SCRIPT.index("_moreInfo(")]
    assert "else this._askHeater();" in heater and "turn_on" not in heater.replace('"turn_off" : "turn_on", plug', "")


def test_each_tab_has_its_own_box():
    """A slow page can only appear in its own tab, and Food is not reloaded on return."""
    assert 'data-slot="${key}"' in SCRIPT
    assert "this._slots[tab]" in SCRIPT


async def test_chosen_calendars_reach_the_page_and_bad_ones_do_not(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, "calendars": ["calendar.family", "calendar.family", "sensor.x", "calendar.a/../b", "calendar.work"],
    })
    await setup(hass, entry)
    assert add.await_args.kwargs["config"]["calendars"] == ["calendar.family", "calendar.work"]


def test_calendar_card_only_reads_and_escapes():
    """Calendar text is written by anyone who can send an invitation."""
    assert set(re.findall(r'callApi\("(\w+)"', SCRIPT)) == {"GET"}
    for field in ("e.title", "e.where", "e.time"):
        assert f"esc({field})" in SCRIPT and f"${{{field}}}" not in SCRIPT


def test_page_is_registered_as_soon_as_its_file_has_loaded():
    """Home Assistant does not wait for a top-level await: a page not yet registered then stays blank."""
    script = (WWW / "koti-panel.js").read_text(encoding="utf-8")
    assert not [line for line in script.splitlines() if re.match(r"(?:(?:const|let|var|export)\b.*=\s*)?await\b", line)]
    # the one background load, which tries again when the phone has no connection
    assert "(async () => {\n  for (let n = 0; !HOME_CSS; n++) {" in script


def test_an_old_page_reloads_itself_only_once_per_version():
    part = SCRIPT[SCRIPT.index("_refreshIfOld() {"):SCRIPT.index("connectedCallback() {")]
    assert part.index('sessionStorage.setItem("koti-reloaded"') < part.index("location.reload()")
    assert SCRIPT.count("location.reload()") == 1


async def test_the_charger_reaches_the_page_only_as_a_switch_and_a_sensor(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, "charger_switch": "switch.car_charger", "charger_power": "sensor.car_charger_power"})
    assert await hass.config_entries.async_setup(entry.entry_id)
    config = add.await_args.kwargs["config"]
    assert (config["charger"], config["charger_power"]) == ("switch.car_charger", "sensor.car_charger_power")
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, "charger_switch": "lock.front", "charger_power": "switch.x"})
    await hass.async_block_till_done()
    config = add.await_args.kwargs["config"]
    assert "charger" not in config and "charger_power" not in config


async def test_machines_to_empty_reach_the_page_only_as_the_right_kind(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, "dishwasher": "sensor.dw", "dishwasher_door": "binary_sensor.dw_door",
        "washer": "switch.washer", "washer_emptied": "script.unlock",
    })
    await setup(hass, entry)
    config = add.await_args.kwargs["config"]
    assert (config["dishwasher"], config["dishwasher_door"]) == ("sensor.dw", "binary_sensor.dw_door")
    assert "washer" not in config and "washer_emptied" not in config


async def test_camera_options_are_only_a_script_and_text_helpers(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        **entry.options, "camera_script": "script.pictures", "front_picture": "input_text.front", "back_picture": "camera.back",
    })
    await setup(hass, entry)
    config = add.await_args.kwargs["config"]
    assert (config["camera_script"], config["front_picture"]) == ("script.pictures", "input_text.front")
    assert "back_picture" not in config


def test_pictures_come_only_from_signed_local_links():
    assert "/^\\/media\\/local\\//.test(got.url)" in SCRIPT
    assert "camera_proxy" not in SCRIPT and "camera/stream" not in SCRIPT


from .test_house import part


def test_the_dishwasher_presses_only_the_chosen_buttons_and_asks_first():
    does = part('msg.what === "dishwasher"', "/* One past day for the house page to replay")
    assert "this._cfg.dishwasher_start" in does and "this._cfg.dishwasher_stop" in does
    assert does.count('"button", "press", press') == 1 and "this._sure(" in does and "msg.id" not in does


def test_a_dishwasher_option_is_only_a_chosen_switch():
    does = part('msg.what === "dishwasher"', "/* One past day for the house page to replay")
    assert "options.includes(msg.option)" in does and "this._cfg.dishwasher_options" in does


async def test_only_switches_are_dishwasher_options(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={**entry.options, "dishwasher_options": ["switch.dw_dry", "switch.dw_dry", "light.x", "bad"]})
    await setup(hass, entry)
    assert add.await_args.kwargs["config"]["dishwasher_options"] == ["switch.dw_dry"]


def test_the_dishwasher_programme_is_only_one_from_the_machines_own_list():
    does = part('msg.what === "dishwasher"', "/* One past day for the house page to replay")
    assert "options.includes(msg.program)" in does and does.count('"select", "select_option"') == 1
    assert "this._cfg.dishwasher_program" in does


def test_the_house_plays_only_chosen_speakers_and_what_koti_listed():
    does = part("async _houseMedia(", "_moreInfo(entityId) {")
    assert "speakers, c.tv_player].find" in does and "offered.get(msg.content_id)" in does
    assert "!item || !item.play" in does and 'startsWith("media-source://")' in does
