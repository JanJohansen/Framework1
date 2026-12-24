import type { EntityState } from "./entity-states.ts";

/** What it means that something with a device class is on. */
const onOffByDeviceClass: Record<string, string> = {
  battery: "Whether the battery is low",
  battery_charging: "Whether the battery is charging",
  carbon_monoxide: "Whether there is carbon monoxide",
  cold: "Whether it is cold",
  connectivity: "Whether it is connected",
  door: "Whether the door is open",
  firmware: "Whether there is newer firmware for the device",
  garage_door: "Whether the garage door is open",
  gas: "Whether there is gas",
  heat: "Whether it is hot",
  light: "Whether there is light",
  lock: "Whether it is unlocked",
  moisture: "Whether it is wet",
  motion: "Whether there is motion",
  moving: "Whether it is moving",
  occupancy: "Whether somebody is there",
  opening: "Whether it is open",
  plug: "Whether it is plugged in",
  power: "Whether there is power",
  presence: "Whether somebody is at home",
  problem: "Whether there is a problem",
  running: "Whether it is running",
  safety: "Whether it is unsafe",
  smoke: "Whether there is smoke",
  sound: "Whether there is sound",
  tamper: "Whether somebody has tampered with it",
  update: "Whether there is an update",
  vibration: "Whether it vibrates",
  window: "Whether the window is open",
};

/** What a sensor measures, by its device class. It says only what is measured, since the same class is used for power that is used and that is made. */
const measurementsByDeviceClass: Record<string, string> = {
  apparent_power: "Apparent power measured",
  aqi: "Air quality index. A lower number is better",
  atmospheric_pressure: "Air pressure measured by the sensor",
  battery: "Battery level",
  carbon_dioxide: "Carbon dioxide in the air",
  carbon_monoxide: "Carbon monoxide in the air",
  current: "Current measured",
  distance: "Distance measured",
  energy: "Energy measured",
  frequency: "Frequency measured",
  gas: "Amount of gas measured",
  humidity: "Humidity measured by the sensor",
  illuminance: "Light level measured by the sensor",
  moisture: "Moisture measured by the sensor",
  pm10: "Particles in the air of up to 10 µm",
  pm25: "Fine particles in the air of up to 2.5 µm",
  power: "Power measured now",
  power_factor: "How much of the power does useful work. The highest is 100 %, or 1",
  pressure: "Pressure measured by the sensor",
  reactive_power: "Reactive power measured",
  signal_strength: "How strong the radio signal is. The closer to 0, the stronger",
  sound_pressure: "Sound level measured by the sensor",
  speed: "Speed measured",
  temperature: "Temperature measured by the sensor",
  voltage: "Voltage measured",
  water: "Amount of water measured",
  weight: "Weight measured",
  wind_speed: "Wind speed measured",
};

/** What the state of an entity is when its domain alone says so. */
const readingsByDomain: Record<string, string> = {
  calendar: "Whether something in the calendar is happening now",
  camera: "What the camera is doing",
  climate: "What it is set to do, such as heat or cool",
  cover: "Whether it is open or closed, or on its way",
  device_tracker: "Where the device is, such as at home",
  event: "When it last happened",
  image: "When the picture was last changed",
  lock: "Whether it is locked or unlocked",
  media_player: "What the player is doing",
  notify: "When a message was last sent through it",
  scene: "When the scene was last used",
  schedule: "Whether it is within the times of the schedule",
  tts: "When it was last used to speak",
  update: "Whether there is a newer version",
  vacuum: "What the vacuum is doing",
  weather: "What the weather is like",
};

/** Said about what is only known by its name. */
export const notExplained = "Home Assistant does not say what it does";

/** What a reading is, such as "Temperature measured by the sensor". It is not what Home Assistant calls the entity, which is its name. */
export function textOfReading(domain: string, { attributes }: EntityState): string {
  const isOnOff = domain === "binary_sensor" || domain === "update";
  const byDeviceClass = isOnOff ? onOffByDeviceClass : domain === "sensor" ? measurementsByDeviceClass : {};
  const deviceClass = attributes.device_class;
  return (typeof deviceClass === "string" && byDeviceClass[deviceClass]) || readingsByDomain[domain] || "What the device reports. Home Assistant does not say more about it";
}
