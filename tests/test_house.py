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


def test_the_frame_can_only_ask_and_replace():
    says = SCRIPT[SCRIPT.index("async _houseSays("):SCRIPT.index("_houseAwake() {")]
    assert "ev.source === frame.contentWindow" in SCRIPT
    assert "_call(" not in says and "callService" not in says and "callWS" not in says
    assert re.findall(r'type: "([^"]+)"', says) == ["render_template"]
