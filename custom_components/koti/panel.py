"""The Koti page in the Home Assistant sidebar.

Built the same way as the Heating (Thermo) and Optima (Eberspächer) pages: a front-end
panel that runs inside Home Assistant's own page with the normal login, so it has no
server, port or password of its own. It is handed only the entities chosen in the options
and may only lock and unlock the chosen lock, run the chosen unlock and re-lock scripts, and switch the
chosen car heater, and switch the lights and switches chosen for the House tab, press the chosen dishwasher start and stop buttons and switch the dishwasher on, choose its programme and switch its chosen wash options, play music on the chosen speakers, steer the chosen TV, and press the chosen "washing machine emptied" button. The sous vide cooker is shown, never switched. The Food tab shows the
chosen app's own page (Ruoka's Recipes) through Home Assistant's ingress, for admins. The Heating and Car tabs show those apps' own pages, with their own
limits. On a phone, open /koti_static/app.html and use Share, Add to Home Screen.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.loader import async_get_integration

from .const import (
    CONF_BACK_PICTURE,
    CONF_CAMERA_SCRIPT,
    CONF_CHARGER,
    CONF_DISHWASHER_OPTIONS,
    CONF_DISHWASHER_POWER,
    CONF_DISHWASHER_PROGRAM,
    CONF_MUSIC_PLAYERS,
    CONF_TV_PLAYER,
    CONF_TV_REMOTE,
    CONF_DISHWASHER_START,
    CONF_DISHWASHER_STOP,
    CONF_FRONT_PICTURE,
    BINARY_KEYS,
    CONF_CALENDARS,
    COMPONENT,
    CONF_FOOD_APP,
    CONF_HEATER,
    CONF_HOUSE_CONTROLS,
    CONF_HOUSE_HEATING,
    CONF_ROBOT,
    CONF_ROBOT_ROOMS_SCRIPT,
    CONF_ROBOT_SCRIPTS,
    CONF_KWH_CHARGES,
    CONF_POWER_DEVICES,
    CONF_POWER_ON_WATTS,
    POWER_ON_WATTS_MAX,
    POWER_ON_WATTS_MIN,
    CONF_LOCK,
    CONF_LOCK_TIME,
    CONF_PANEL_ENABLED,
    CONF_RELOCK_SCRIPT,
    CONF_PEOPLE,
    CONF_SCHOOL,
    CONF_SOUS_VIDE,
    CONF_UNLOCK_SCRIPT,
    CONF_WASHER_EMPTIED,
    DOMAIN,
    PANEL_ICON,
    PANEL_PATH,
    PANEL_TITLE,
    SENSOR_KEYS,
    STATIC_URL,
    TAB_PANELS,
)
from .util import is_app_slug, is_entity_id, is_time, school_children

WWW = Path(__file__).parent / "www"
_STATIC_DONE = f"{DOMAIN}_static_path"
_LAUNCH_URL = f"{DOMAIN}_launch_url"


def panel_config(entry: ConfigEntry) -> dict[str, Any]:
    """What the panel may read and control: only well-formed ids of the right kind."""
    options = entry.options
    config: dict[str, Any] = {"tabs": dict(TAB_PANELS)}
    for option, key in SENSOR_KEYS.items():
        if is_entity_id(options.get(option), "sensor"):
            config[key] = options[option]
    for option, key in BINARY_KEYS.items():
        if is_entity_id(options.get(option), "binary_sensor"):
            config[key] = options[option]
    for option, key, domain in (
        (CONF_LOCK, "lock", "lock"),
        (CONF_UNLOCK_SCRIPT, "unlock_script", "script"),
        (CONF_RELOCK_SCRIPT, "relock_script", "script"),
        (CONF_HEATER, "heater", "switch"),
        (CONF_CHARGER, "charger", "switch"),
        (CONF_SOUS_VIDE, "sous_vide", "switch"),
        (CONF_DISHWASHER_START, "dishwasher_start", "button"),
        (CONF_DISHWASHER_STOP, "dishwasher_stop", "button"),
        (CONF_DISHWASHER_POWER, "dishwasher_power", "switch"),
        (CONF_DISHWASHER_PROGRAM, "dishwasher_program", "select"),
        (CONF_TV_PLAYER, "tv_player", "media_player"),
        (CONF_TV_REMOTE, "tv_remote", "remote"),
        (CONF_WASHER_EMPTIED, "washer_emptied", "input_button"),
        (CONF_CAMERA_SCRIPT, "camera_script", "script"),
        (CONF_FRONT_PICTURE, "front_picture", "input_text"),
        (CONF_BACK_PICTURE, "back_picture", "input_text"),
    ):
        if is_entity_id(options.get(option), domain):
            config[key] = options[option]
    people = [p for p in options.get(CONF_PEOPLE) or [] if is_entity_id(p, "person")]
    config["people"] = list(dict.fromkeys(people))
    config["school"] = school_children(options.get(CONF_SCHOOL) or [])
    calendars = [c for c in options.get(CONF_CALENDARS) or [] if is_entity_id(c, "calendar")]
    if calendars:
        config["calendars"] = list(dict.fromkeys(calendars))
    controls = [c for c in options.get(CONF_HOUSE_CONTROLS) or []
                if is_entity_id(c, "light") or is_entity_id(c, "switch")]
    if controls:
        config["house_controls"] = list(dict.fromkeys(controls))
    heating = [c for c in options.get(CONF_HOUSE_HEATING) or [] if is_entity_id(c, "climate")]
    if heating:
        config["house_heating"] = list(dict.fromkeys(heating))
    if is_entity_id(options.get(CONF_ROBOT), "vacuum"):
        config["robot"] = options[CONF_ROBOT]
        scripts = [r for r in options.get(CONF_ROBOT_SCRIPTS) or [] if is_entity_id(r, "script")]
        config["robot_scripts"] = list(dict.fromkeys(scripts))
        if is_entity_id(options.get(CONF_ROBOT_ROOMS_SCRIPT), "script"):
            config["robot_rooms_script"] = options[CONF_ROBOT_ROOMS_SCRIPT]
    extras = [s for s in options.get(CONF_DISHWASHER_OPTIONS) or [] if is_entity_id(s, "switch")]
    if extras:
        config["dishwasher_options"] = list(dict.fromkeys(extras))
    speakers = [m for m in options.get(CONF_MUSIC_PLAYERS) or [] if is_entity_id(m, "media_player")]
    if speakers:
        config["music_players"] = list(dict.fromkeys(speakers))
    lock_time = options.get(CONF_LOCK_TIME)
    if is_time(lock_time):
        config["lock_time"] = lock_time
    charges = options.get(CONF_KWH_CHARGES)
    if isinstance(charges, (int, float)) and not isinstance(charges, bool) and 0 <= charges <= 100:
        config["kwh_charges"] = round(float(charges), 3)
    devices = [d for d in options.get(CONF_POWER_DEVICES) or [] if is_entity_id(d, "sensor")]
    if devices:
        config["power_devices"] = list(dict.fromkeys(devices))
    watts = options.get(CONF_POWER_ON_WATTS)
    if isinstance(watts, (int, float)) and not isinstance(watts, bool) and not math.isnan(watts):
        config["power_on_watts"] = int(round(min(max(watts, POWER_ON_WATTS_MIN), POWER_ON_WATTS_MAX)))
    if is_app_slug(options.get(CONF_FOOD_APP)):
        config["food_app"] = options[CONF_FOOD_APP]
    return config


def _available(hass: HomeAssistant) -> bool:
    """Whether the front end can show a panel (it is absent on a bare Home Assistant)."""
    return getattr(hass, "http", None) is not None and "frontend" in hass.config.components


async def async_register_panel(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Add the sidebar panel, or take it away when it is turned off in the options."""
    async_remove_panel(hass)
    if not entry.options.get(CONF_PANEL_ENABLED, True) or not _available(hass):
        return
    from homeassistant.components import frontend, panel_custom

    if not hass.data.get(_STATIC_DONE):
        await hass.http.async_register_static_paths([StaticPathConfig(STATIC_URL, str(WWW), False)])
        hass.data[_STATIC_DONE] = True
    version = (await async_get_integration(hass, DOMAIN)).version
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=COMPONENT,
        frontend_url_path=PANEL_PATH,
        module_url=f"{STATIC_URL}/koti-panel.js?v={version}",
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        require_admin=False,
        config=panel_config(entry),
    )
    hass.data[_LAUNCH_URL] = f"{STATIC_URL}/app-launch.js?v={version}"
    frontend.add_extra_js_url(hass, hass.data[_LAUNCH_URL])


def async_remove_panel(hass: HomeAssistant) -> None:
    """Take the sidebar panel away (nothing happens if it is not there)."""
    if not _available(hass):
        return
    from homeassistant.components import frontend

    if PANEL_PATH in hass.data.get(frontend.DATA_PANELS, {}):
        frontend.async_remove_panel(hass, PANEL_PATH)
    if url := hass.data.pop(_LAUNCH_URL, None):
        frontend.remove_extra_js_url(hass, url)
