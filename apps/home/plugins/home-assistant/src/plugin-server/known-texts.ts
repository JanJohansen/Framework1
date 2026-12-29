import { domainOf, type EntityEntry } from "./registry.ts";

/** What a setting or a reading is, in words for somebody at home. */
interface KnownText {
  /** In a few words, where the name that the integration gives it is hard to understand. It begins the help text, and the name of the port stays what the integration calls it. */
  summary?: string;
  /** What it means or does. It is shown for the value, for what can be asked of it, and for what can be pressed. */
  text: string;
}

const whenPowerReturns: KnownText = {
  summary: "On or off when power returns",
  text: "Whether the device is on or off when it gets power again, such as after a power cut. It can also go back to what it was",
};
const ringtone = (event: string): KnownText => ({ text: `The sound that the chime plays ${event}` });
const sensitivity = (what: string): KnownText => ({ text: `How easily the camera reacts to ${what}` });
const replacedIn = (part: string): KnownText => ({ text: `Time left until Roborock recommends a new ${part}` });
const sunTime = (event: string): KnownText => ({ text: `The next time that ${event}` });

/**
 * Home Assistant names what a device has, but does not explain it. These are explained here, by the domain, the integration
 * and what the integration calls it: its key for translations, or its name where it has no such key. One without the last
 * part is for what has a name that is not listed, and no key.
 *
 * What is written here has been looked up in the documentation or the code of the integration or the device. Leave out what
 * is only guessed from a name: a text that says that something is not explained is better than one that is wrong. Names that
 * users give their own things do not belong here.
 */
const knownTexts: Record<string, KnownText> = {
  // Lamps and plugs
  "number.matter.on_level": {
    summary: "Brightness when turned on",
    text: "The brightness that the lamp takes each time it is turned on, such as from F1. It is empty while the lamp takes the one it had last",
  },
  "number.matter.power_on_level": {
    summary: "Brightness when power returns",
    text: "The brightness that the lamp takes when it gets power again, such as after a power cut or from a switch on the wall. It is seen only if the lamp also turns on then. It is empty while the lamp takes the one it had last",
  },
  "number.matter.power_on_color_temperature": {
    summary: "Colour temperature when power returns",
    text: "How warm or cold the white is when the lamp gets power again, such as after a power cut or from a switch on the wall",
  },
  "number.matter.on_off_transition_time": { summary: "Fade time", text: "How long the lamp takes to fade in when it is turned on, and to fade out when it is turned off" },
  "number.matter.on_transition_time": { summary: "Fade-in time", text: "How long the lamp takes to fade in when it is turned on" },
  "number.matter.off_transition_time": { summary: "Fade-out time", text: "How long the lamp takes to fade out when it is turned off" },
  "select.matter.startup_on_off": whenPowerReturns,
  "select.mqtt.Power-on behavior": whenPowerReturns,
  "sensor.matter.battery_replacement_description": { text: "The type of battery that the device uses" },

  // Zigbee devices through Zigbee2MQTT
  "number.mqtt.Detection interval": { text: "The time between two detections" },
  "select.mqtt.Motion sensitivity": { text: "How easily the sensor reacts to motion" },
  "select.mqtt.Log level": { text: "How much Zigbee2MQTT writes in its log" },
  "switch.mqtt.Permit join": { text: "Lets new devices join the Zigbee network while it is on" },
  "switch.mqtt.Trigger indicator": { text: "Whether the device shows it when it detects something" },
  "sensor.mqtt.Linkquality": { summary: "Link quality", text: "How good the Zigbee signal of the device is. A higher number is better" },
  "sensor.mqtt.Last seen": { text: "When the device was last heard from" },

  // Cameras, doorbells and chimes from Reolink
  "binary_sensor.reolink.person": { text: "Whether the camera sees a person" },
  "binary_sensor.reolink.vehicle": { text: "Whether the camera sees a vehicle" },
  "binary_sensor.reolink.pet": { text: "Whether the camera sees a pet" },
  "binary_sensor.reolink.package": { text: "Whether the camera sees a package" },
  "binary_sensor.reolink.visitor": { text: "On for a moment when somebody presses the doorbell" },
  "number.reolink.volume": { text: "How loud the device is" },
  "number.reolink.volume_speak": { text: "How loud speech from the device is" },
  "number.reolink.volume_doorbell": { text: "How loud the doorbell itself is" },
  "number.reolink.motion_sensitivity": sensitivity("motion"),
  "number.reolink.ai_person_sensitivity": sensitivity("people"),
  "number.reolink.ai_vehicle_sensitivity": sensitivity("vehicles"),
  "number.reolink.ai_pet_sensitivity": sensitivity("pets"),
  "number.reolink.ai_package_sensitivity": sensitivity("packages"),
  "number.reolink.auto_quick_reply_time": { text: "How long after a press on the doorbell the automatic quick reply is played" },
  "number.reolink.silent_time": { text: "How long the chime stays silent" },
  "select.reolink.auto_quick_reply_message": { text: "The message that the doorbell plays by itself some time after a press on it" },
  "select.reolink.play_quick_reply_message": { text: "Plays the chosen message on the doorbell now" },
  "select.reolink.day_night_mode": { text: "Whether the picture is in colour, in black and white, or changes by itself" },
  "sensor.reolink.day_night_state": { text: "Whether the camera shows its picture for day or for night now" },
  "select.reolink.doorbell_led": { text: "When the light of the doorbell button is on" },
  "select.reolink.motion_tone": ringtone("when there is motion"),
  "select.reolink.people_tone": ringtone("when the camera sees a person"),
  "select.reolink.visitor_tone": ringtone("when somebody presses the doorbell"),
  "select.reolink.vehicle_tone": ringtone("when the camera sees a vehicle"),
  "select.reolink.package_tone": ringtone("when the camera sees a package"),
  "select.reolink.pet_tone": ringtone("when the camera sees a pet"),
  "switch.reolink.led": { text: "Whether the light of the chime is used" },
  "switch.reolink.ir_lights": { text: "Uses infrared light to see in the dark. When this is off, the infrared light is always off" },
  "switch.reolink.record": { text: "Whether the device records video" },
  "switch.reolink.record_audio": { text: "Whether recordings have sound" },
  "switch.reolink.siren_on_event": { text: "Sounds the siren of the camera when it detects something" },
  "switch.reolink.doorbell_button_sound": { text: "Whether the doorbell makes a sound itself when somebody presses it" },
  "switch.reolink.email": { text: "Sends an email when the camera detects something" },
  "switch.reolink.ftp_upload": { text: "Uploads recordings to an FTP server when the camera detects something" },
  "switch.reolink.push_notifications": { text: "Sends notifications to the Reolink app when the camera detects something" },
  "switch.reolink.privacy_mode": { text: "Shuts the camera down, so that it neither shows nor records anything. Most of its other settings cannot be used meanwhile" },
  "siren.reolink.siren": { text: "Whether the siren sounds" },

  // Robot vacuums from Roborock
  "binary_sensor.roborock.in_cleaning": { text: "Whether a cleaning is going on, also while the vacuum charges in the middle of it" },
  "binary_sensor.roborock.mop_attached": { text: "Whether the mop is attached" },
  "binary_sensor.roborock.mop_drying_status": { text: "Whether the dock is drying the mop" },
  "binary_sensor.roborock.water_box_attached": { text: "Whether the water box is attached" },
  "binary_sensor.roborock.water_shortage": { text: "Whether the water box is low on water" },
  "binary_sensor.roborock.clean_box_empty": { summary: "Clean water missing", text: "Whether the dock is out of clean water, or its box for clean water is not in place" },
  "binary_sensor.roborock.dirty_box_full": { summary: "Dirty water full", text: "Whether the box for dirty water in the dock is full or not in place" },
  "binary_sensor.roborock.clean_fluid_empty": { summary: "Cleaning fluid missing", text: "Whether the dock is low on cleaning fluid, or its container is not in place" },
  "number.roborock.volume": { text: "How loud the voice of the vacuum is" },
  "select.roborock.mop_intensity": { text: "How hard the vacuum mops" },
  "select.roborock.mop_mode": { text: "How the vacuum moves over the floor when it mops" },
  "select.roborock.selected_map": { text: "The map that the vacuum uses now, such as the one of a floor" },
  "select.roborock.dust_collection_mode": { text: "How the dock empties the dust bin of the vacuum" },
  "sensor.roborock.status": { text: "What the vacuum is doing" },
  "sensor.roborock.vacuum_error": { text: "What is wrong with the vacuum, if anything" },
  "sensor.roborock.dock_error": { text: "What is wrong with the dock, if anything" },
  "sensor.roborock.current_room": { text: "The room that the vacuum is in" },
  "sensor.roborock.clean_percent": { text: "How much of the cleaning is done" },
  "sensor.roborock.cleaning_area": { text: "How much floor has been cleaned in this cleaning, or in the last one" },
  "sensor.roborock.cleaning_time": { text: "How long this cleaning has taken, or how long the last one took" },
  "sensor.roborock.last_clean_start": { text: "When the last cleaning began" },
  "sensor.roborock.last_clean_end": { text: "When the last cleaning ended" },
  "sensor.roborock.total_cleaning_area": { text: "How much floor the vacuum has cleaned in its life" },
  "sensor.roborock.total_cleaning_time": { text: "How long the vacuum has cleaned in its life" },
  "sensor.roborock.total_cleaning_count": { text: "How many times the vacuum has cleaned in its life" },
  "sensor.roborock.main_brush_time_left": replacedIn("main brush"),
  "sensor.roborock.side_brush_time_left": replacedIn("side brush"),
  "sensor.roborock.filter_time_left": replacedIn("air filter"),
  "sensor.roborock.strainer_time_left": replacedIn("strainer in the dock"),
  "sensor.roborock.sensor_time_left": { text: "Time left until the sensors of the vacuum should be cleaned" },
  "sensor.roborock.mop_drying_remaining_time": { text: "Time left until the mop is dry" },
  "switch.roborock.child_lock": { text: "Blocks the buttons on the vacuum, so that nothing happens when they are pressed" },
  "switch.roborock.dnd_switch": { text: "Keeps the vacuum from cleaning and speaking between the two times that are set for it" },
  "switch.roborock.dust_emptying": { text: "Whether the dock is emptying the dust bin. It can be started and stopped" },
  "switch.roborock.mop_washing": { text: "Whether the dock is washing the mop. It can be started and stopped" },
  "switch.roborock.mop_drying": { text: "Whether the dock is drying the mop. It can be started and stopped" },
  "time.roborock.dnd_start_time": { text: "From when the vacuum neither cleans nor speaks, if Do not disturb is on" },
  "time.roborock.dnd_end_time": { text: "Until when the vacuum neither cleans nor speaks, if Do not disturb is on" },
  "button.roborock.resolve_dock_error": { text: "Tells the dock that the cause of its error is fixed, such as an empty water box" },
  "button.roborock": { text: "Starts this routine, which is made in the Roborock app" },

  // Tablets with Fully Kiosk Browser
  "binary_sensor.fully_kiosk.kiosk_mode": { text: "Whether the tablet is locked to Fully Kiosk Browser" },
  "binary_sensor.fully_kiosk.plugged_in": { text: "Whether the tablet is plugged in" },
  "number.fully_kiosk.screensaver_time": { text: "How long the tablet is left alone before the screensaver starts" },
  "number.fully_kiosk.screensaver_brightness": { text: "How bright the screen is during the screensaver. 255 is the brightest" },
  "number.fully_kiosk.screen_off_time": { text: "How long the tablet is left alone before its screen turns off" },
  "number.fully_kiosk.screen_brightness": { text: "How bright the screen is. 255 is the brightest" },
  "sensor.fully_kiosk.current_page": { text: "The address of the page that is shown" },
  "sensor.fully_kiosk.foreground_app": { text: "The app that is shown on the tablet" },
  "sensor.fully_kiosk.screen_orientation": { text: "How the screen is turned" },
  "sensor.fully_kiosk.internal_storage_free_space": { text: "Free space for files on the tablet" },
  "sensor.fully_kiosk.internal_storage_total_space": { text: "All space for files on the tablet" },
  "sensor.fully_kiosk.ram_free_memory": { text: "Free working memory of the tablet" },
  "sensor.fully_kiosk.ram_total_memory": { text: "All working memory of the tablet" },
  "switch.fully_kiosk.screensaver": { text: "Whether the screensaver is shown" },
  "switch.fully_kiosk.screen_on": { text: "Whether the screen is on" },
  "switch.fully_kiosk.maintenance": { text: "Whether the tablet is locked for maintenance, so that it cannot be used meanwhile" },
  "switch.fully_kiosk.kiosk": { text: "Locks the tablet to Fully Kiosk Browser" },
  "switch.fully_kiosk.motion_detection": { text: "Lets the tablet look for motion. The picture of its camera is only there while this is on" },
  "button.fully_kiosk.to_foreground": { text: "Shows Fully Kiosk Browser on the tablet" },
  "button.fully_kiosk.to_background": { text: "Hides Fully Kiosk Browser, and shows what is behind it" },
  "button.fully_kiosk.load_start_url": { text: "Opens the start page of Fully Kiosk Browser" },
  "button.fully_kiosk.clear_cache": { text: "Removes what Fully Kiosk Browser has saved of the pages it has shown" },
  "image.fully_kiosk.screenshot": { text: "When the picture of the screen was last taken" },

  // Plugs, relays and shutters from Shelly
  "binary_sensor.shelly.overheating": { text: "Whether the device is too hot" },
  "binary_sensor.shelly.overpowering": { text: "Whether more power is used through the device than it allows" },
  "binary_sensor.shelly.overvoltage": { text: "Whether the voltage is higher than the device allows" },
  "binary_sensor.shelly.overcurrent": { text: "Whether the current is higher than the device allows" },
  "binary_sensor.shelly.input": { text: "Whether the switch that is connected to the device is on" },
  "sensor.shelly.energy_returned": { text: "Energy that has gone back through the device, such as from solar panels" },

  // Zigbee adapters from SMLIGHT
  "binary_sensor.smlight.ethernet": { text: "Whether the adapter is connected with a network cable" },
  "binary_sensor.smlight.internet": { text: "Whether the adapter can reach the internet" },
  "sensor.smlight.device_mode": { text: "How the adapter is connected: by network cable, Wi-Fi or USB" },
  "sensor.smlight.firmware_channel": { text: "Whether the adapter gets finished firmware, or firmware that is still being developed" },
  "sensor.smlight.zigbee_type": { text: "What the Zigbee chip works as, such as the coordinator of the network or a router" },
  "switch.smlight.disable_led": { summary: "Lights off", text: "Turns off all the small lights on the adapter" },
  "switch.smlight.night_mode": { summary: "Lights off at night", text: "Turns off the small lights on the adapter at night, at the times that are set on its own web page" },
  "switch.smlight.auto_zigbee_update": { text: "Installs new Zigbee firmware by itself when it is released" },

  // Home Assistant, its backups and the sun
  "event.backup.automatic_backup_event": { text: "Sent when Home Assistant begins an automatic backup, and when it succeeds or fails" },
  "sensor.backup.backup_manager_state": { text: "What Home Assistant is doing with backups now" },
  "sensor.backup.next_scheduled_automatic_backup": { text: "When Home Assistant makes its next backup" },
  "sensor.backup.last_successful_automatic_backup": { text: "When Home Assistant last made a backup that succeeded" },
  "sensor.backup.last_attempted_automatic_backup": { text: "When Home Assistant last tried to make a backup" },
  "sensor.backup.last_successful_automatic_backup_size": { text: "How large the last backup that succeeded is" },
  "sensor.sun.next_dawn": sunTime("it begins to get light"),
  "sensor.sun.next_dusk": sunTime("it has become dark after sunset"),
  "sensor.sun.next_midnight": sunTime("the sun is at its lowest"),
  "sensor.sun.next_noon": sunTime("the sun is at its highest"),
  "sensor.sun.next_rising": sunTime("the sun rises"),
  "sensor.sun.next_setting": sunTime("the sun sets"),

  // Solar power
  "sensor.forecast_solar.energy_production_today": { text: "Energy that the solar panels are expected to make today" },
  "sensor.forecast_solar.energy_production_today_remaining": { text: "Energy that the solar panels are expected to make in the rest of today" },
  "sensor.forecast_solar.energy_production_tomorrow": { text: "Energy that the solar panels are expected to make tomorrow" },
  "sensor.forecast_solar.energy_current_hour": { text: "Energy that the solar panels are expected to make in this hour" },
  "sensor.forecast_solar.energy_next_hour": { text: "Energy that the solar panels are expected to make in the next hour" },
  "sensor.forecast_solar.power_production_now": { text: "Power that the solar panels are expected to make now" },
  "sensor.forecast_solar.power_highest_peak_time_today": { text: "When the solar panels are expected to make the most power today" },
  "sensor.forecast_solar.power_highest_peak_time_tomorrow": { text: "When the solar panels are expected to make the most power tomorrow" },
  "sensor.fronius.error_code": { text: "The number of the error that the inverter reports" },
  "sensor.fronius.error_message": { text: "The error that the inverter reports" },
  "sensor.fronius.status_message": { text: "What the inverter is doing" },

  // Network and downloads
  "binary_sensor.upnp.wan_status": { text: "Whether the router is connected to the internet" },
  "sensor.upnp.external_ip": { text: "The address that the home has on the internet" },
  "sensor.upnp.download_speed": { text: "How fast data comes from the internet now" },
  "sensor.upnp.upload_speed": { text: "How fast data goes to the internet now" },
  "binary_sensor.sabnzbd.warnings": { text: "Whether SABnzbd has warnings to look at" },
  "number.sabnzbd.speedlimit": { summary: "Speed limit", text: "The fastest that SABnzbd may download, in percent of the highest speed that is set in it" },
  "sensor.sabnzbd.status": { text: "What SABnzbd is doing" },
  "sensor.sabnzbd.speed": { text: "How fast SABnzbd downloads now" },
  "sensor.sabnzbd.queue": { text: "The size of everything in the download queue" },
  "sensor.sabnzbd.left": { text: "How much of the download queue is left" },
  "sensor.sabnzbd.queue_count": { text: "How many downloads are in the queue" },
  "sensor.sabnzbd.free_disk_space": { text: "Free space on the disk that SABnzbd downloads to" },
  "sensor.sabnzbd.total_disk_space": { text: "The size of the disk that SABnzbd downloads to" },
  "sensor.sabnzbd.overall_total": { text: "How much SABnzbd has downloaded in all" },
  "button.sabnzbd.pause": { text: "Pauses all downloads" },
  "button.sabnzbd.resume": { text: "Continues the downloads after a pause" },
};

/** The whole help text. */
export const helpTextOf = ({ summary, text }: KnownText): string => (summary === undefined ? text : `${summary}. ${text}`);

/** What is known about what an entity is, or `undefined` when nobody has explained it here. */
export function knownTextOf({ entity_id: entityId, platform, translation_key: key, original_name: originalName }: EntityEntry): KnownText | undefined {
  const group = `${domainOf(entityId)}.${platform}`;
  return key ? knownTexts[`${group}.${key}`] : (knownTexts[`${group}.${originalName}`] ?? knownTexts[group]);
}
