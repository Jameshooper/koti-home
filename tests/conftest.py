"""Shared fixtures: a house with a lock, prices, a car heater and three Wilma children."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.koti.const import (
    CONF_HEATER, CONF_LOCK, CONF_LOCK_TIME, CONF_OUTDOOR, CONF_PEOPLE, CONF_PRICE, CONF_SCHOOL, DOMAIN,
)


@pytest.fixture(scope="session", autouse=True)
def dns_thread_running():
    """Start the DNS library's helper thread now, so no test is blamed for leaving it behind.

    The first test that opens a web connection would start it otherwise, and it never stops.
    """
    try:
        import pycares

        pycares._shutdown_manager.start()
    except (ImportError, AttributeError):
        pass


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield


@pytest.fixture
def house(hass):
    hass.states.async_set("lock.front", "locked")
    hass.states.async_set("switch.optima_heating", "off")
    hass.states.async_set("sensor.optima_status", "OFF")
    hass.states.async_set("sensor.outdoor", "-2.3", {"device_class": "temperature"})
    hass.states.async_set("sensor.nordpool", "5.7", {"today": [5.0] * 24})
    hass.states.async_set("person.adult_one", "home")
    hass.states.async_set("person.adult_two", "not_home")
    for kid in ("first_child", "second_child"):
        hass.states.async_set(f"sensor.wilma_{kid}_summary", "0")


@pytest.fixture
def entry(hass):
    e = MockConfigEntry(
        domain=DOMAIN, title="Koti", data={},
        options={
            CONF_LOCK: "lock.front", CONF_HEATER: "switch.optima_heating", CONF_OUTDOOR: "sensor.outdoor",
            CONF_PRICE: "sensor.nordpool", CONF_PEOPLE: ["person.adult_one"], CONF_LOCK_TIME: "21:00",
            CONF_SCHOOL: ["sensor.wilma_first_child_summary"],
        },
    )
    e.add_to_hass(hass)
    return e


@pytest.fixture
def frontend(hass):
    """Pretend the front end is loaded, and record what the panel asks of it."""
    hass.http = MagicMock()
    hass.http.async_register_static_paths = AsyncMock()
    hass.config.components.add("frontend")
    with (
        patch("homeassistant.components.panel_custom.async_register_panel", new=AsyncMock()) as add,
        patch("homeassistant.components.frontend.async_remove_panel") as remove,
        patch("homeassistant.components.frontend.add_extra_js_url"),
        patch("homeassistant.components.frontend.remove_extra_js_url"),
    ):
        hass.data.setdefault("frontend_panels", {})
        yield add, remove
