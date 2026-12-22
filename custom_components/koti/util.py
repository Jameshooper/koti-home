"""Small helpers shared by the config flow and the panel."""

from __future__ import annotations

import re
from typing import Any

from homeassistant.core import HomeAssistant

_TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
_SLUG = re.compile(r"^[a-z0-9_]{1,64}$")


def is_entity_id(value: Any, domain: str) -> bool:
    """Whether value looks like an entity id in the given domain."""
    if not isinstance(value, str) or value.count(".") != 1:
        return False
    found, object_id = value.split(".")
    return found == domain and bool(object_id) and object_id.replace("_", "").isalnum()


def is_time(value: Any) -> bool:
    """Whether value is a 24-hour HH:MM time."""
    return isinstance(value, str) and bool(_TIME.match(value))


def is_app_slug(value: Any) -> bool:
    """Whether value looks like a Home Assistant app (add-on) slug, such as 31ab0dc4_ruoka."""
    return isinstance(value, str) and bool(_SLUG.match(value))


def school_children(summaries: list[str]) -> list[dict[str, str]]:
    """Each Wilma child from their summary sensor, with the sibling entities beside it.

    The Wilma integration names a child's entities after one base, such as
    sensor.wilma_first_child_summary, sensor.wilma_first_child_schedule and
    calendar.wilma_first_child_timetable.
    """
    children: list[dict[str, str]] = []
    for summary in dict.fromkeys(summaries):
        if not is_entity_id(summary, "sensor") or not summary.endswith("_summary"):
            continue
        base = summary[len("sensor.") : -len("_summary")]
        children.append(
            {
                "summary": summary,
                "schedule": f"sensor.{base}_schedule",
                "calendar": f"calendar.{base}_timetable",
            }
        )
    return children


def suggest(hass: HomeAssistant) -> dict[str, Any]:
    """Sensible first choices from what this Home Assistant has."""
    ids = {state.entity_id for state in hass.states.async_all()}

    def first(*candidates: str) -> str | None:
        return next((c for c in candidates if c in ids), None)

    locks = sorted(s.entity_id for s in hass.states.async_all("lock"))
    return {
        "lock": locks[0] if locks else None,
        "people": sorted(s.entity_id for s in hass.states.async_all("person")),
        "school": sorted(i for i in ids if i.startswith("sensor.wilma_") and i.endswith("_summary")),
        "relock_script": first("script.relock_front_door"),
        "price_month_sensor": first("sensor.helen_exact_cost_estimated_energy_price_this_month"),
        "heater_switch": first("switch.optima_heating"),
        "heater_status": first("sensor.optima_status"),
        "dinner_menu": first("sensor.ruoka_dinner_menu"),
        "sous_vide_switch": first("switch.isv_100w2_0_sous_vide_running"),
        "sous_vide_water": first("sensor.isv_100w2_0_sous_vide_water_temperature"),
        "sous_vide_core": first("sensor.meater_internal"),
        "sous_vide_progress": first("sensor.pasteurisation_kill_progress"),
        "sous_vide_remaining": first("sensor.pasteurisation_hold_remaining"),
    }
