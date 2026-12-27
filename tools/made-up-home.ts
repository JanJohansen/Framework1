import type { TestHome } from "../apps/server/browser-test/home.ts";

/** A client that can own objects. */
export type Owner = Awaited<ReturnType<TestHome["connectAdministrator"]>>;

const minute = 60_000;
const day = 24 * 60 * minute;
const lampsAndSensors = [
  "Bathroom climate", "Bedroom remote", "Bedside lamp", "Floor lamp", "Garden climate", "Garden lamp",
  "Hall lamp", "Kitchen lamp 1", "Kitchen lamp 2", "Kitchen speaker", "Living room climate",
];

/**
 * Fills a test home with made-up things that look like those of a real one, so that pictures show long names,
 * many settings, old values and errors. `owner` gets a doorbell with every type of port, an oven with errors
 * and a note. The devices are in the made-up Home Assistant, such as `home-assistant/device/lamp`.
 */
export async function fillHome(home: TestHome, owner: Owner): Promise<void> {
  addDevices(home);
  await addDoorbell(owner);
  owner.announce("oven", {
    type: ["oven@1"],
    name: "Oven",
    description: "Bakes",
    tags: { room: ["Kitchen"] },
    definition: { outputs: { temperature: state("Temperature", number("°C")) } },
    outputs: { temperature: { value: 180, ts: Date.now() }, error: { value: ["The door does not close", "No contact with the fan"] } },
  } as never);
  owner.announce("empty", { type: ["note@1"], name: "Only a note" } as never);
  await addPumpThatIsGone(home);
}

/** Lamps, sensors and a power strip with two outlets, in the made-up Home Assistant. */
function addDevices(home: TestHome): void {
  const others = lampsAndSensors.map((name) => {
    const id = name.toLowerCase().replaceAll(" ", "_");
    const isLamp = name.includes("lamp");
    return { id, name, isLamp, entityId: `${isLamp ? "light" : "sensor"}.${id}` };
  });
  home.homeAssistant.setLists({
    devices: [
      device("lamp", "Reading lamp"),
      device("strip", "Office power strip", { model: "Six outlets" }),
      device("left", "Desk outlet", { via_device_id: "strip" }),
      device("right", "Printer outlet", { via_device_id: "strip" }),
      ...others.map(({ id, name }) => device(id, name)),
    ],
    registry: [
      entity("lamp", "light.lamp", null),
      entity("lamp", "button.lamp_identify", "Identify", "diagnostic"),
      entity("lamp", "sensor.lamp_rssi", "Signal strength", "diagnostic"),
      entity("lamp", "number.lamp_on_level", "On level", "config"),
      entity("lamp", "number.lamp_power_on_level", "Power-on level", "config"),
      entity("lamp", "number.lamp_power_on_color_temperature", "Power-on color temperature", "config"),
      entity("lamp", "select.lamp_power_on_behavior", "Power-on behavior", "config"),
      entity("lamp", "number.lamp_transition", "Off transition time", "config"),
      entity("strip", "switch.strip_lock", "Child lock"),
      entity("left", "switch.strip_left", null),
      entity("left", "sensor.strip_left_power", "Power"),
      entity("right", "switch.strip_right", null),
      ...others.map(({ id, entityId }) => entity(id, entityId, null)),
    ],
  });

  const now = Date.now() / 1000;
  const add = (id: string, value: string, attributes: Record<string, unknown> = {}, minutesAgo = 20) =>
    home.homeAssistant.add(id, { state: value, attributes, changed: now - minutesAgo * 60 });
  add("light.lamp", "on", { supported_color_modes: ["color_temp", "hs"], brightness: 128, color_temp_kelvin: 2700, rgb_color: [255, 170, 90], min_color_temp_kelvin: 2202, max_color_temp_kelvin: 6500 }, 3000);
  add("button.lamp_identify", "unknown", { device_class: "identify" });
  add("sensor.lamp_rssi", "-61", { unit_of_measurement: "dBm", device_class: "signal_strength" }, 1);
  add("number.lamp_on_level", "255", { min: 0, max: 255, step: 1 });
  add("number.lamp_power_on_level", "200", { min: 0, max: 255, step: 1 }, 45);
  add("number.lamp_power_on_color_temperature", "2700", { unit_of_measurement: "K", min: 2200, max: 6500, step: 1 }, 400);
  add("select.lamp_power_on_behavior", "previous", { options: ["on", "off", "previous"] });
  add("number.lamp_transition", "0.5", { unit_of_measurement: "s", min: 0, max: 6553.5, step: 0.1 });
  add("switch.strip_lock", "off");
  add("switch.strip_left", "on");
  add("switch.strip_right", "off");
  add("sensor.strip_left_power", "42", { device_class: "power", unit_of_measurement: "W" });
  for (const { entityId, isLamp } of others) {
    if (isLamp) add(entityId, "on", { supported_color_modes: ["brightness"], brightness: 200 });
    else add(entityId, "21.4", { device_class: "temperature", unit_of_measurement: "°C" });
  }
}

/** Has every type of port, value and setting, also some without a value. */
async function addDoorbell(owner: Owner): Promise<void> {
  const now = Date.now();
  const choice = (...values: string[]) => ({ type: "string@1", choices: values.map((value) => ({ value })) });
  const config = {
    quiet: { valueType: "boolean@1", description: "No sound at night", default: true },
    delay_before_the_recording_is_deleted: { valueType: { type: "number@1", min: 0, max: 30, unit: "days" }, description: "How long recordings are kept", default: 7 },
    token: { valueType: "string@1", secret: true, description: "The access token" },
  };
  const doorbell = owner.announce("doorbell", {
    type: ["doorbell@1"],
    name: "Doorbell",
    description: "Dingdong Pro doorbell with a camera, software 5.0.12",
    tags: { room: ["Hall"], integration: ["dingdong"] },
    definition: {
      inputs: {
        night: state("Night light", "boolean@1", "Whether the button is lit in the dark"),
        volume: state("Volume", { ...number("%"), min: 0, max: 100 }, "How loud the bell is"),
        light: state("Light colour", "rgb-color@1", "The colour of the ring around the button"),
        sensitivity: state("Sensitivity", choice("low", "medium", "high"), "How easily it notices somebody"),
        greeting: state("Greeting", "string@1", "What it says to somebody at the door"),
        missing: state("Lens heater", "boolean@1"),
      },
      outputs: {
        night: state("Night light", "boolean@1", "Whether the button is lit in the dark"),
        volume: state("Volume", number("%")),
        somebody: state("Somebody is there", "boolean@1", "Whether it sees a person right now"),
        battery: state("Battery", number("%"), "Battery level"),
        modes: state("Recent visitors", "string[]@1"),
        heater: state("Lens heater", "boolean@1"),
        load: state("Processor load", number("%"), "Sent only while somebody looks"),
        _uptime: state("_uptime", "number@1", "Seconds since it started"),
        _pulse: state("_pulse", "number@1"),
        rang: { portType: "event", valueType: "string@1", name: "Rang", description: "Somebody pressed the button" },
        parcel: { portType: "event", valueType: "string@1", name: "Package", description: "Something was left at the door" },
      },
      calls: {
        sound: {
          name: "Play a sound",
          description: "Plays one of its sounds",
          arguments: { sound: { valueType: choice("ding dong", "chime", "dog"), name: "Sound" }, times: { valueType: { type: "number@1", min: 1, max: 5 }, name: "Times", optional: true } },
          result: "string@1",
        },
        find: { name: "Identify", description: "Blinks" },
      },
      config,
    },
    outputs: {
      night: { value: true, ts: now - 30 * minute },
      volume: { value: 70, ts: now - 45 * minute },
      somebody: { value: false, ts: now - 15 * minute },
      battery: { value: 71, ts: now - 50 * minute },
      modes: { value: ["The neighbour", "A parcel service", "Somebody unknown"], ts: now - 150 * minute },
      load: { onDemand: true },
      _uptime: { value: 8123 },
      _pulse: { onDemand: true },
    },
    whileNeeded: {
      load: () => {
        let count = 0;
        const timer = setInterval(() => doorbell.patch({ outputs: { load: { value: 20 + (count++ % 9), ts: Date.now() } } } as never), 500);
        return () => clearInterval(timer);
      },
      _pulse: () => {
        doorbell.patch({ outputs: { _pulse: { value: 60, ts: Date.now() } } } as never);
        return () => {};
      },
    },
    onInput: { night: () => {}, volume: () => {}, light: () => {}, sensitivity: () => {}, greeting: () => {} },
    onCall: { sound: async ({ sound }: { sound: string }) => `played ${sound}`, find: () => {} },
  } as never);
  // A setting that comes later, as when a plugin is updated.
  await owner.patch(`${owner.name}/doorbell`, { definition: { config: { ...config, ring: { valueType: "rgb-color@1", description: "The colour of the ring at night" } } } } as never);
}

/** The program that owns the pump is not connected any more, and its value is two days old. */
async function addPumpThatIsGone(home: TestHome): Promise<void> {
  const cellar = await home.connectAdministrator("cellar");
  cellar.announce("pump", {
    type: ["pump@1"],
    name: "Cellar pump",
    tags: { room: ["Cellar"] },
    definition: { outputs: { flow: state("Flow", number("l/min")) } },
    outputs: { flow: { value: 12, ts: Date.now() - 2 * day } },
  } as never);
  // Until F1 has received it.
  await Bun.sleep(300);
  cellar.close();
}

function state(name: string, valueType: unknown, description?: string) {
  return { portType: "state", valueType, name, description };
}

function number(unit: string) {
  return { type: "number@1", unit };
}

/** A device in the list of the made-up Home Assistant. */
function device(id: string, name: string, more: Record<string, unknown> = {}) {
  return { id, name, name_by_user: null, area_id: "living_room", disabled_by: null, identifiers: [], manufacturer: "Lumen", model: "E27 colour bulb", sw_version: "1.0.21", via_device_id: null, ...more };
}

/** An entity of a device there. One without a name is the device itself. */
function entity(deviceId: string, entityId: string, name: string | null, category: "config" | "diagnostic" | null = null) {
  return { entity_id: entityId, original_name: name, name: null, area_id: null, device_id: deviceId, platform: "matter", entity_category: category };
}
