"""Setting Koti up and changing it."""
from __future__ import annotations

from homeassistant import config_entries
from homeassistant.data_entry_flow import FlowResultType

from custom_components.koti.const import CONF_FOOD_APP, CONF_LOCK, CONF_LOCK_TIME, CONF_PANEL_ENABLED, CONF_SCHOOL, DOMAIN


async def test_setup_suggests_what_the_house_has(hass, house):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] is FlowResultType.FORM
    schema = {str(k): k for k in result["data_schema"].schema}
    assert schema[CONF_LOCK].description["suggested_value"] == "lock.front"
    hass.states.async_set("sensor.ruoka_dinner_menu", "Tacos")
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    schema = {str(k): k for k in result["data_schema"].schema}
    assert schema["dinner_menu"].description["suggested_value"] == "sensor.ruoka_dinner_menu"
    assert schema[CONF_SCHOOL].default() == ["sensor.wilma_first_child_summary", "sensor.wilma_second_child_summary"]


async def test_setup_creates_one_entry_and_checks_input(hass, house):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    bad = await hass.config_entries.flow.async_configure(result["flow_id"], {CONF_LOCK_TIME: "9pm", CONF_SCHOOL: ["sensor.outdoor"], CONF_FOOD_APP: "Ruoka App"})
    assert bad["errors"] == {CONF_LOCK_TIME: "bad_time", CONF_SCHOOL: "not_wilma", CONF_FOOD_APP: "bad_slug"}
    done = await hass.config_entries.flow.async_configure(result["flow_id"], {CONF_LOCK: "lock.front", CONF_LOCK_TIME: "21:00", CONF_SCHOOL: [], CONF_FOOD_APP: "31ab0dc4_ruoka"})
    assert done["type"] is FlowResultType.CREATE_ENTRY
    assert done["options"][CONF_LOCK] == "lock.front"
    again = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert again["type"] is FlowResultType.ABORT


async def test_options_can_hide_the_page(hass, house, entry):
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    done = await hass.config_entries.options.async_configure(result["flow_id"], {**entry.options, CONF_PANEL_ENABLED: False})
    assert done["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options[CONF_PANEL_ENABLED] is False


async def test_options_form_accepts_power_devices(hass, house, entry):
    result = await hass.config_entries.options.async_init(entry.entry_id)
    schema = {str(k): k for k in result["data_schema"].schema}
    assert schema["power_on_watts"].default() == 300
    assert schema["power_devices"].default() == []
    done = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {**entry.options, "power_devices": ["sensor.dishwasher_power"], "power_on_watts": 400, CONF_PANEL_ENABLED: True},
    )
    assert done["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options["power_devices"] == ["sensor.dishwasher_power"]
    assert entry.options["power_on_watts"] == 400


async def test_options_form_accepts_calendars(hass, house, entry):
    result = await hass.config_entries.options.async_init(entry.entry_id)
    schema = {str(k): k for k in result["data_schema"].schema}
    assert schema["calendars"].default() == []
    done = await hass.config_entries.options.async_configure(
        result["flow_id"], {**entry.options, "calendars": ["calendar.family"], CONF_PANEL_ENABLED: True}
    )
    assert done["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options["calendars"] == ["calendar.family"]
