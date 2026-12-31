"""Constants for Koti."""

from __future__ import annotations

DOMAIN = "koti"

# Door
CONF_LOCK = "lock"
CONF_FRONT_DOOR = "front_door"
CONF_BACK_DOOR = "back_door"
CONF_LOCK_BATTERY = "lock_battery"
CONF_UNLOCK_SCRIPT = "unlock_script"
CONF_RELOCK_SCRIPT = "relock_script"
CONF_LOCK_TIME = "lock_time"

# House
CONF_OUTDOOR = "outdoor_sensor"
CONF_INDOOR = "indoor_sensor"
CONF_PEOPLE = "people"

# Electricity
CONF_PRICE = "price_sensor"
CONF_PRICE_AVERAGE = "price_average_sensor"
CONF_PRICE_PAID = "price_paid_sensor"
CONF_PRICE_MONTH = "price_month_sensor"
CONF_KWH_CHARGES = "kwh_charges"
CONF_ENERGY_MONTH = "energy_month_sensor"
CONF_COST_LAST_MONTH = "cost_last_month_sensor"
CONF_POWER_DEVICES = "power_devices"
CONF_POWER_ON_WATTS = "power_on_watts"
POWER_ON_WATTS_DEFAULT = 300
POWER_ON_WATTS_MIN = 50
POWER_ON_WATTS_MAX = 5000

# Car
CONF_CAR_BATTERY = "car_battery"
CONF_CAR_FUEL = "car_fuel"
CONF_CAR_RANGE = "car_range"
CONF_CAR_COST = "car_cost_month"
CONF_HEATER = "heater_switch"
CONF_HEATER_STATUS = "heater_status"
CONF_CHARGER = "charger_switch"
CONF_CHARGER_POWER = "charger_power"

# School
CONF_SCHOOL = "school"

# Today's calendar
CONF_CALENDARS = "calendars"

# Food (Ruoka)
CONF_DINNER = "dinner_menu"
CONF_SOUS_VIDE = "sous_vide_switch"
CONF_SV_WATER = "sous_vide_water"
CONF_SV_CORE = "sous_vide_core"
CONF_SV_PROGRESS = "sous_vide_progress"
CONF_SV_REMAINING = "sous_vide_remaining"
CONF_FOOD_APP = "food_app"

# House (the 3D page): what it may switch on and off
CONF_HOUSE_CONTROLS = "house_controls"
CONF_HOUSE_HEATING = "house_heating"
# The robot hoover, and the scripts that clean a room each. Scripts, so that each home can keep the
# hoover away from its own cat bowls and cables; a plain "clean this room" would drive over them.
CONF_ROBOT = "robot"
CONF_ROBOT_SCRIPTS = "robot_scripts"
# Cleans several of those rooms one after another. It gets their entity ids as `rooms`.
CONF_ROBOT_ROOMS_SCRIPT = "robot_rooms_script"

# The dishwasher's buttons in the House tab. Starting and stopping are asked once more outside the frame.
CONF_DISHWASHER_START = "dishwasher_start"
CONF_DISHWASHER_STOP = "dishwasher_stop"
CONF_DISHWASHER_POWER = "dishwasher_power"
CONF_DISHWASHER_PROGRAM = "dishwasher_program"
CONF_DISHWASHER_OPTIONS = "dishwasher_options"
# Music players and the TV the House tab may play on and steer
CONF_MUSIC_PLAYERS = "music_players"
CONF_TV_PLAYER = "tv_player"
CONF_TV_REMOTE = "tv_remote"

# Machines to empty: the page says when a finished load is still inside
CONF_DISHWASHER = "dishwasher"
CONF_DISHWASHER_DOOR = "dishwasher_door"
CONF_WASHER = "washer"
CONF_WASHER_EMPTIED = "washer_emptied"

# Pictures from the cameras. A script takes them (it can lift the cameras' privacy mode for a moment) and
# writes in each camera's text helper where the picture is, when it was taken and why.
CONF_CAMERA_SCRIPT = "camera_script"
CONF_FRONT_PICTURE = "front_picture"
CONF_BACK_PICTURE = "back_picture"

CONF_PANEL_ENABLED = "panel_enabled"

# Sensors the panel reads, keyed by option, and the name the panel knows each by.
SENSOR_KEYS: dict[str, str] = {
    CONF_LOCK_BATTERY: "lock_battery",
    CONF_OUTDOOR: "outdoor",
    CONF_INDOOR: "indoor",
    CONF_PRICE: "price",
    CONF_PRICE_AVERAGE: "price_average",
    CONF_PRICE_PAID: "price_paid",
    CONF_PRICE_MONTH: "price_month",
    CONF_ENERGY_MONTH: "energy_month",
    CONF_COST_LAST_MONTH: "cost_last_month",
    CONF_CAR_BATTERY: "car_battery",
    CONF_CAR_FUEL: "car_fuel",
    CONF_CAR_RANGE: "car_range",
    CONF_CAR_COST: "car_cost",
    CONF_HEATER_STATUS: "heater_status",
    CONF_CHARGER_POWER: "charger_power",
    CONF_DINNER: "dinner",
    CONF_SV_WATER: "sv_water",
    CONF_SV_CORE: "sv_core",
    CONF_SV_PROGRESS: "sv_progress",
    CONF_SV_REMAINING: "sv_remaining",
    CONF_DISHWASHER: "dishwasher",
    CONF_WASHER: "washer",
}
BINARY_KEYS: dict[str, str] = {CONF_FRONT_DOOR: "front_door", CONF_BACK_DOOR: "back_door", CONF_DISHWASHER_DOOR: "dishwasher_door"}

# The pages of the other apps shown as tabs, by their sidebar path.
TAB_PANELS = {"heating": "thermo", "car": "eberspaecher", "games": "games"}

PANEL_PATH = "koti"
PANEL_TITLE = "Koti"
PANEL_ICON = "mdi:home-heart"
COMPONENT = "koti-panel"
STATIC_URL = "/koti_static"
APP_FLAG = "koti-app"
