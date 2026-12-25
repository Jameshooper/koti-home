"""The House tab: your own 3D house page, kept as one private file on this Home Assistant.

The file is not part of Koti: an admin chooses it in the House tab, and it is stored in the
configuration folder as koti_house.html. It is handed out only over the signed-in connection
(never at an open web address), and the page shows it in a sealed frame with no network
access and no access to Home Assistant (see koti-panel.js).
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.util.file import write_utf8_file_atomic

HOUSE_FILE = "koti_house.html"
MAX_LENGTH = 3_000_000  # Home Assistant itself refuses messages over 4 MB
DOCTYPE = "<!doctype html>"


def is_house_page(html: str) -> bool:
    """Whether this looks like a whole page of a sensible size.

    The page must start with its doctype: the panel puts the frame's security rules right
    after it, before anything in the file can run.
    """
    return len(html) <= MAX_LENGTH and html[: len(DOCTYPE)].lower() == DOCTYPE


def _read(path: Path) -> str | None:
    try:
        html = path.read_text(encoding="utf-8")
    except (FileNotFoundError, UnicodeDecodeError):
        return None
    return html if is_house_page(html) else None


@callback
def async_setup_house(hass: HomeAssistant) -> None:
    """Add the two commands the House tab uses."""
    websocket_api.async_register_command(hass, ws_get_house)
    websocket_api.async_register_command(hass, ws_set_house)


@websocket_api.websocket_command({vol.Required("type"): "koti/house"})
@websocket_api.async_response
async def ws_get_house(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Hand the house page to anyone signed in, like the rest of Koti."""
    html = await hass.async_add_executor_job(_read, Path(hass.config.path(HOUSE_FILE)))
    connection.send_result(msg["id"], {"html": html})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "koti/house/set", vol.Required("html"): str})
@websocket_api.async_response
async def ws_set_house(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Store a new house page."""
    if not is_house_page(msg["html"]):
        connection.send_error(msg["id"], websocket_api.ERR_INVALID_FORMAT, "That is not a house page")
        return
    await hass.async_add_executor_job(
        write_utf8_file_atomic, hass.config.path(HOUSE_FILE), msg["html"], True
    )
    connection.send_result(msg["id"])
