"""Config and options flow: choose what the Today page shows."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import selector

from .const import (
    CONF_BACK_DOOR,
    CONF_BACK_PICTURE,
    CONF_CALENDARS,
    CONF_CAMERA_SCRIPT,
    CONF_CAR_BATTERY,
    CONF_CAR_COST,
    CONF_CAR_FUEL,
    CONF_CAR_RANGE,
    CONF_CHARGER,
    CONF_CHARGER_POWER,
    CONF_DINNER,
    CONF_DISHWASHER,
    CONF_DISHWASHER_DOOR,
    CONF_DISHWASHER_OPTIONS,
    CONF_DISHWASHER_POWER,
    CONF_DISHWASHER_PROGRAM,
    CONF_MUSIC_PLAYERS,
    CONF_TV_PLAYER,
    CONF_TV_REMOTE,
    CONF_DISHWASHER_START,
    CONF_DISHWASHER_STOP,
    CONF_FOOD_APP,
    CONF_SOUS_VIDE,
    CONF_SV_CORE,
    CONF_SV_PROGRESS,
    CONF_SV_REMAINING,
    CONF_SV_WATER,
    CONF_COST_LAST_MONTH,
    CONF_ENERGY_MONTH,
    CONF_FRONT_DOOR,
    CONF_FRONT_PICTURE,
    CONF_HEATER,
    CONF_HEATER_STATUS,
    CONF_HOUSE_CONTROLS,
    CONF_HOUSE_HEATING,
    CONF_ROBOT,
    CONF_ROBOT_ROOMS_SCRIPT,
    CONF_ROBOT_SCRIPTS,
    CONF_INDOOR,
    CONF_LOCK,
    CONF_LOCK_BATTERY,
    CONF_LOCK_TIME,
    CONF_OUTDOOR,
    CONF_PANEL_ENABLED,
    CONF_PEOPLE,
    CONF_PRICE,
    CONF_PRICE_AVERAGE,
    CONF_PRICE_MONTH,
    CONF_PRICE_PAID,
    CONF_KWH_CHARGES,
    CONF_POWER_DEVICES,
    CONF_POWER_ON_WATTS,
    POWER_ON_WATTS_DEFAULT,
    POWER_ON_WATTS_MAX,
    POWER_ON_WATTS_MIN,
    CONF_RELOCK_SCRIPT,
    CONF_SCHOOL,
    CONF_UNLOCK_SCRIPT,
    CONF_WASHER,
    CONF_WASHER_EMPTIED,
    DOMAIN,
)
from .util import is_app_slug, is_time, suggest


def _entity(domain: str | list[str], **extra: Any) -> selector.EntitySelector:
    return selector.EntitySelector(selector.EntitySelectorConfig(domain=domain, **extra))


# Optional single-entity fields, in the order the form shows them.
_FIELDS: list[tuple[str, str, dict[str, Any]]] = [
    (CONF_LOCK, "lock", {}),
    (CONF_UNLOCK_SCRIPT, "script", {}),
    (CONF_RELOCK_SCRIPT, "script", {}),
    (CONF_FRONT_DOOR, "binary_sensor", {}),
    (CONF_BACK_DOOR, "binary_sensor", {}),
    (CONF_LOCK_BATTERY, "sensor", {}),
    (CONF_OUTDOOR, "sensor", {"device_class": "temperature"}),
    (CONF_INDOOR, "sensor", {"device_class": "temperature"}),
    (CONF_PRICE, "sensor", {}),
    (CONF_PRICE_AVERAGE, "sensor", {}),
    (CONF_PRICE_PAID, "sensor", {}),
    (CONF_PRICE_MONTH, "sensor", {}),
    (CONF_ENERGY_MONTH, "sensor", {}),
    (CONF_COST_LAST_MONTH, "sensor", {}),
    (CONF_HEATER, "switch", {}),
    (CONF_HEATER_STATUS, "sensor", {}),
    (CONF_CHARGER, "switch", {}),
    (CONF_CHARGER_POWER, "sensor", {"device_class": "power"}),
    (CONF_CAR_BATTERY, "sensor", {}),
    (CONF_CAR_FUEL, "sensor", {}),
    (CONF_CAR_RANGE, "sensor", {}),
    (CONF_CAR_COST, "sensor", {}),
    (CONF_DINNER, "sensor", {}),
    (CONF_SOUS_VIDE, "switch", {}),
    (CONF_SV_WATER, "sensor", {}),
    (CONF_SV_CORE, "sensor", {}),
    (CONF_SV_PROGRESS, "sensor", {}),
    (CONF_SV_REMAINING, "sensor", {}),
    (CONF_DISHWASHER, "sensor", {}),
    (CONF_DISHWASHER_DOOR, "binary_sensor", {}),
    (CONF_DISHWASHER_START, "button", {}),
    (CONF_DISHWASHER_STOP, "button", {}),
    (CONF_DISHWASHER_POWER, "switch", {}),
    (CONF_DISHWASHER_PROGRAM, "select", {}),
    (CONF_DISHWASHER_OPTIONS, "switch", {"multiple": True}),
    (CONF_MUSIC_PLAYERS, "media_player", {"multiple": True}),
    (CONF_TV_PLAYER, "media_player", {}),
    (CONF_TV_REMOTE, "remote", {}),
    (CONF_WASHER, "sensor", {}),
    (CONF_WASHER_EMPTIED, "input_button", {}),
    (CONF_CAMERA_SCRIPT, "script", {}),
    (CONF_FRONT_PICTURE, "input_text", {}),
    (CONF_BACK_PICTURE, "input_text", {}),
]


def _schema(hass: HomeAssistant, values: dict[str, Any], with_panel_toggle: bool) -> vol.Schema:
    fields: dict[Any, Any] = {}
    for key, domain, extra in _FIELDS:
        fields[vol.Optional(key, description={"suggested_value": values.get(key)})] = _entity(
            domain, **extra
        )
    fields[vol.Optional(CONF_KWH_CHARGES, description={"suggested_value": values.get(CONF_KWH_CHARGES)})] = (
        selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=0, max=100, step=0.01, mode=selector.NumberSelectorMode.BOX, unit_of_measurement="c/kWh"
            )
        )
    )
    fields[vol.Optional(CONF_POWER_DEVICES, default=values.get(CONF_POWER_DEVICES) or [])] = _entity(
        "sensor", multiple=True, device_class="power"
    )
    fields[vol.Optional(CONF_POWER_ON_WATTS, default=values.get(CONF_POWER_ON_WATTS, POWER_ON_WATTS_DEFAULT))] = (
        selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=POWER_ON_WATTS_MIN, max=POWER_ON_WATTS_MAX, step=1,
                mode=selector.NumberSelectorMode.BOX, unit_of_measurement="W",
            )
        )
    )
    fields[vol.Optional(CONF_LOCK_TIME, default=values.get(CONF_LOCK_TIME, "21:00"))] = (
        selector.TextSelector()
    )
    fields[vol.Optional(CONF_PEOPLE, default=values.get(CONF_PEOPLE) or [])] = _entity(
        "person", multiple=True
    )
    fields[vol.Optional(CONF_SCHOOL, default=values.get(CONF_SCHOOL) or [])] = _entity(
        "sensor", multiple=True
    )
    fields[vol.Optional(CONF_CALENDARS, default=values.get(CONF_CALENDARS) or [])] = _entity(
        "calendar", multiple=True
    )
    fields[vol.Optional(CONF_HOUSE_CONTROLS, default=values.get(CONF_HOUSE_CONTROLS) or [])] = _entity(
        ["light", "switch"], multiple=True
    )
    fields[vol.Optional(CONF_HOUSE_HEATING, default=values.get(CONF_HOUSE_HEATING) or [])] = _entity(
        "climate", multiple=True
    )
    fields[vol.Optional(CONF_ROBOT, description={"suggested_value": values.get(CONF_ROBOT)})] = _entity("vacuum")
    fields[vol.Optional(CONF_ROBOT_SCRIPTS, default=values.get(CONF_ROBOT_SCRIPTS) or [])] = _entity(
        "script", multiple=True
    )
    fields[vol.Optional(CONF_ROBOT_ROOMS_SCRIPT, description={"suggested_value": values.get(CONF_ROBOT_ROOMS_SCRIPT)})] = _entity(
        "script"
    )
    fields[vol.Optional(CONF_FOOD_APP, description={"suggested_value": values.get(CONF_FOOD_APP)})] = (
        selector.TextSelector()
    )
    if with_panel_toggle:
        fields[vol.Required(CONF_PANEL_ENABLED, default=values.get(CONF_PANEL_ENABLED, True))] = (
            selector.BooleanSelector()
        )
    return vol.Schema(fields)


def _check(user_input: dict[str, Any]) -> dict[str, str]:
    errors: dict[str, str] = {}
    if user_input.get(CONF_LOCK_TIME) and not is_time(user_input[CONF_LOCK_TIME]):
        errors[CONF_LOCK_TIME] = "bad_time"
    if user_input.get(CONF_FOOD_APP) and not is_app_slug(user_input[CONF_FOOD_APP]):
        errors[CONF_FOOD_APP] = "bad_slug"
    for summary in user_input.get(CONF_SCHOOL) or []:
        if not summary.endswith("_summary"):
            errors[CONF_SCHOOL] = "not_wilma"
    return errors


def _first_values(hass: HomeAssistant) -> dict[str, Any]:
    found = suggest(hass)
    values: dict[str, Any] = {
        CONF_LOCK: found["lock"],
        CONF_RELOCK_SCRIPT: found["relock_script"],
        CONF_PRICE_MONTH: found["price_month_sensor"],
        CONF_PEOPLE: found["people"],
        CONF_SCHOOL: found["school"],
        CONF_HEATER: found["heater_switch"],
        CONF_HEATER_STATUS: found["heater_status"],
        CONF_DINNER: found["dinner_menu"],
        CONF_SOUS_VIDE: found["sous_vide_switch"],
        CONF_SV_WATER: found["sous_vide_water"],
        CONF_SV_CORE: found["sous_vide_core"],
        CONF_SV_PROGRESS: found["sous_vide_progress"],
        CONF_SV_REMAINING: found["sous_vide_remaining"],
    }
    return {k: v for k, v in values.items() if v}


class KotiConfigFlow(ConfigFlow, domain=DOMAIN):
    """Set Koti up once for the house."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _check(user_input)
            if not errors:
                return self.async_create_entry(title="Koti", data={}, options=user_input)
        return self.async_show_form(
            step_id="user",
            data_schema=_schema(self.hass, user_input or _first_values(self.hass), False),
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return KotiOptionsFlow()


class KotiOptionsFlow(OptionsFlow):
    """Change what the page shows, or hide it."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _check(user_input)
            if not errors:
                return self.async_create_entry(data=user_input)
        values = user_input or dict(self.config_entry.options)
        return self.async_show_form(
            step_id="init", data_schema=_schema(self.hass, values, True), errors=errors
        )
