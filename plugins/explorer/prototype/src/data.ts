/** Made-up objects that behave a little like real ones: what is asked for happens after a moment, readings move, and buttons are pressed. */
import { reactive } from "vue";

/** `both` is a state that can be set and read. */
export type PortType = "out" | "both" | "event" | "call" | "callout" | "stream-in" | "stream-out";
export interface Argument { id: string; name: string; type: string; min?: number; max?: number; unit?: string; choices?: string[]; optional?: boolean; value?: unknown }
export interface Port {
  id: string; name: string; type: string; port: PortType; description: string;
  value?: unknown; asked?: unknown; updated: number; min?: number; max?: number; step?: number; unit?: string; choices?: string[];
  history: number[]; events?: { at: number; text: string }[]; args?: Argument[]; result?: string; drifts?: number; linkedTo?: string;
}
export interface F1Object { id: string; name: string; description: string; room?: string; integration: string; type: string; online: boolean; error?: string; via?: string; ports: Port[] }

const start = Date.now();
const ago = (minutes: number) => start - minutes * 60_000;
type Extra = Partial<Port>;
const make = (port: PortType) => (name: string, type: string, value: unknown, description: string, extra: Extra = {}): Port => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, "_"), name, type, port, value, description, updated: ago(3 + ((name.length * 7) % 50)), history: [], ...extra,
});
const both = make("both"), out = make("out");
const event = (name: string, description: string, events: Port["events"] = []): Port => ({ ...make("event")(name, "event", undefined, description), events });
const call = (name: string, description: string, args: Argument[] = []): Port => ({ ...make("call")(name, "call", undefined, description), args });
const on = (value: boolean, what = "the lamp"): Port => both("On", "boolean@1", value, `Whether ${what} is on`);
const percent = { min: 0, max: 100, unit: "%" };
const identify = call("Identify", "Makes the device show which one it is, such as by blinking");
const available = out("Available", "boolean@1", true, "Whether Home Assistant can reach the device");

const lampSettings = () => [
  both("On level", "number@1", 100, "How bright it gets when it is turned on", percent),
  both("Power-on level", "number@1", 80, "How bright it is after a power cut", percent),
  both("Power-on colour temperature", "number@1", 2700, "How warm the white is after a power cut", { min: 2202, max: 4000, unit: "K" }),
  both("Power-on behaviour", "enum@1", "previous", "What it does when the power returns", { choices: ["on", "off", "toggle", "previous"] }),
  both("Off transition time", "number@1", 0.5, "How long it takes to fade out", { min: 0, max: 65534, step: 0.1, unit: "s" }),
];
const lamp = (id: string, name: string, room: string, isOn: boolean, colour = false, online = true): F1Object => ({
  id: `home-assistant/device/${id}`, name, description: "Lumen E27 colour bulb, software 1.0.21", room, integration: "matter", type: "home-assistant.device@1", online,
  ...(online ? {} : { error: "Home Assistant has no contact with it" }),
  ports: [
    on(isOn), both("Brightness", "number@1", isOn ? 50 : 20, "How bright it is", percent),
    both("Colour temperature", "number@1", 2700, "How warm or cold the white is. A low number is warm", { min: 2202, max: 4000, unit: "K" }),
    ...(colour ? [both("Colour", "rgb-color@1", "#ffaa5a", "The colour of the light")] : []),
    ...lampSettings(), out("Firmware", "boolean@1", false, "Whether an update is available"), out("Signal strength", "number@1", -61, "How well it hears the network", { unit: "dBm", drifts: 2 }), { ...available, value: online }, { ...identify },
  ],
});
const outlet = (id: string, name: string, isOn: boolean, power: number): F1Object => ({
  id: `home-assistant/device/${id}`, name, description: "Outlet of a power strip", room: "Office", integration: "wifi-plug", type: "home-assistant.device@1", online: true, via: "home-assistant/device/strip",
  ports: [
    on(isOn, "the outlet"), out("Power", "number@1", power, "Power the device uses now", { unit: "W", drifts: power / 12 }), out("Energy", "number@1", 41.7, "Energy the device has used", { unit: "kWh" }),
    out("Voltage", "number@1", 231.4, "Voltage measured", { unit: "V", drifts: 0.6 }), out("Current", "number@1", 0.18, "Current measured", { unit: "A", drifts: 0.01 }),
    out("Overheating", "boolean@1", false, "Whether it is too hot"), out("Overpowering", "boolean@1", false, "Whether too much power is used"), { ...available },
  ],
});
const sensor = (id: string, name: string, room: string, temperature: number, humidity: number): F1Object => ({
  id: `home-assistant/device/${id}`, name, description: "Breeze climate sensor, software 3.2", room, integration: "zigbee", type: "home-assistant.device@1", online: true,
  ports: [out("Temperature", "number@1", temperature, "Temperature measured by the sensor", { unit: "°C", drifts: 0.1 }), out("Humidity", "number@1", humidity, "Humidity measured by the sensor", { unit: "%", drifts: 0.5 }), out("Battery", "number@1", 87, "Battery level", { unit: "%" }), out("Battery low", "boolean@1", false, "Whether the battery must be changed"), { ...available }, { ...identify }],
});

/** Which of F1's four port types it is. */
export function typeOf({ port }: Port): "state" | "event" | "call" | "stream" {
  return port === "event" ? "event" : port === "call" || port === "callout" ? "call" : port.startsWith("stream") ? "stream" : "state";
}

export const objects = reactive<F1Object[]>([
  lamp("reading-lamp", "Reading lamp", "Living room", true, true), lamp("floor-lamp", "Floor lamp", "Living room", false), lamp("hall-lamp", "Hall lamp", "Hall", true), lamp("bed-lamp", "Bedside lamp", "Bedroom", false),
  lamp("garden-lamp", "Garden lamp", "Garden", false, false, false), lamp("kitchen-1", "Kitchen lamp 1", "Kitchen", true), lamp("kitchen-2", "Kitchen lamp 2", "Kitchen", true),
  {
    id: "home-assistant/device/strip", name: "Office power strip", description: "Watt & Co power strip with 4 outlets, software 1.4.4", room: "Office", integration: "wifi-plug", type: "home-assistant.device@1", online: true,
    ports: [both("Child lock", "boolean@1", false, "Whether the buttons on it are locked"), both("LED brightness", "number@1", 30, "How bright its own lights are", percent), out("Total power", "number@1", 143, "Power that all outlets use now", { unit: "W", drifts: 8 }), out("Device temperature", "number@1", 48.2, "How hot it is inside", { unit: "°C", drifts: 0.3 }), out("Firmware", "boolean@1", true, "Whether an update is available"), { ...available }, { ...identify }],
  },
  outlet("outlet-1", "Desk outlet", true, 96), outlet("outlet-2", "Monitor outlet", true, 47), outlet("outlet-3", "Printer outlet", false, 0), outlet("outlet-4", "Spare outlet", false, 0),
  {
    id: "home-assistant/device/vacuum", name: "Robot vacuum", description: "Sweepy 9 Pro, software 02.18.70", room: "Hall", integration: "sweepy", type: "home-assistant.device@1", online: true,
    ports: [
      out("Status", "enum@1", "charging", "What it does right now", { choices: ["charging", "cleaning", "returning"] }), out("Battery", "number@1", 100, "Battery level", { unit: "%" }),
      both("Cleaning mode", "enum@1", "vacuum and mop", "What it does when it cleans", { choices: ["vacuum", "mop", "vacuum and mop"] }), both("Suction", "enum@1", "balanced", "How hard it sucks", { choices: ["quiet", "balanced", "turbo", "max"] }),
      both("Water flow", "enum@1", "medium", "How wet the mop is", { choices: ["off", "low", "medium", "high"] }), both("Volume", "number@1", 40, "How loud it speaks", percent),
      both("Do not disturb", "boolean@1", true, "Whether it stays quiet at night"), both("Quiet from", "time@1", "22:00", "When the quiet hours begin"), both("Quiet until", "time@1", "07:30", "When the quiet hours end"),
      both("Mop drying", "boolean@1", true, "Whether the mop is dried after use"), both("Drying time", "enum@1", "3 h", "How long the mop is dried", { choices: ["2 h", "3 h", "4 h"] }), both("Child lock", "boolean@1", false, "Whether the buttons on it are locked"),
      out("Cleaned area", "number@1", 62.5, "How much was cleaned the last time", { unit: "m²" }), out("Cleaning time", "number@1", 71, "How long the last cleaning took", { unit: "min" }), out("Main brush left", "number@1", 212, "Hours before the brush must be changed", { unit: "h" }), out("Filter left", "number@1", 64, "Hours before the filter must be changed", { unit: "h" }), out("Error", "string@1", "none", "What is wrong with it"), { ...available },
      event("Finished", "It has finished a cleaning", [{ at: ago(190), text: "62.5 m²" }]),
      call("Full cleaning", "Cleans every room"), call("Clean a room", "Cleans one room", [{ id: "room", name: "Room", type: "enum@1", choices: ["Hall", "Kitchen", "Living room"], value: "Kitchen" }, { id: "times", name: "Times", type: "number@1", min: 1, max: 3, optional: true, value: 1 }]), { ...identify },
    ],
  },
  {
    id: "home-assistant/device/remote", name: "Bedroom remote", description: "Clicky remote with 4 buttons, software 24.4", room: "Bedroom", integration: "matter", type: "home-assistant.device@1", online: true,
    ports: [event("Button 1", "The top left button", [{ at: ago(1), text: "pressed" }, { at: ago(43), text: "held" }]), event("Button 2", "The top right button", [{ at: ago(600), text: "pressed" }]), event("Button 3", "The bottom left button"), event("Button 4", "The bottom right button"), out("Battery", "number@1", 62, "Battery level", { unit: "%" }), { ...available }, { ...identify }],
  },
  {
    id: "announcer/kitchen", name: "Kitchen speaker", description: "Says things out loud", room: "Kitchen", integration: "announcer", type: "announcer.speaker@1", online: true,
    ports: [both("Volume", "number@1", 35, "How loud it is", percent), both("Muted", "boolean@1", false, "Whether it is silent"), out("Speaking", "boolean@1", false, "Whether it says something right now"), event("Heard", "Somebody said its name", [{ at: ago(12), text: "“lights off”" }]), call("Say", "Reads a text out loud", [{ id: "text", name: "Text", type: "string@1", value: "Dinner is ready" }, { id: "volume", name: "Volume", type: "number@1", ...percent, optional: true, value: 50 }]), call("Stop", "Stops what it is saying")],
  },
  {
    id: "home-assistant/device/doorbell", name: "Doorbell", description: "Dingdong Pro doorbell with a camera, software 5.0.12", room: "Hall", integration: "dingdong", type: "home-assistant.device@1", online: true,
    ports: [
      both("Night light", "boolean@1", true, "Whether the button is lit in the dark"), both("Volume", "number@1", 70, "How loud the bell is", percent), both("Light colour", "rgb-color@1", "#2ec4ff", "The colour of the ring around the button"), both("Sensitivity", "enum@1", "medium", "How easily it notices somebody", { choices: ["low", "medium", "high"] }),
      out("Somebody is there", "boolean@1", false, "Whether it sees a person right now"), out("Battery", "number@1", 71, "Battery level", { unit: "%" }), { ...available },
      event("Rang", "Somebody pressed the button", [{ at: ago(26), text: "pressed" }, { at: ago(310), text: "pressed" }]), event("Package", "Something was left at the door", [{ at: ago(1500), text: "left" }]),
      call("Play a sound", "Plays one of its sounds", [{ id: "sound", name: "Sound", type: "enum@1", choices: ["ding dong", "chime", "dog"], value: "chime" }]), { ...identify },
      { ...make("callout")("Unlock the door", "call", undefined, "What it calls when it knows the face"), linkedTo: "Front door", updated: ago(190) },
      { ...make("stream-out")("Camera", "video@1", undefined, "What the camera sees") }, { ...make("stream-in")("Speaker", "audio@1", undefined, "Sound that is played at the door") },
    ],
  },
  sensor("climate-1", "Living room climate", "Living room", 21.4, 44), sensor("climate-2", "Bathroom climate", "Bathroom", 22.9, 61), sensor("climate-3", "Garden climate", "Garden", 3.2, 88),
  { id: "plugin/home-assistant", name: "Home Assistant", description: "Shows the devices of a Home Assistant installation", integration: "f1", type: "plugin@1", online: true, ports: [both("Enabled", "boolean@1", true, "Whether F1 runs the plugin"), out("Running", "boolean@1", true, "Whether it runs right now"), out("Restarts", "number@1", 0, "How often it was started again")] },
]);

for (const object of objects) for (const port of object.ports) {
  if (port.type !== "number@1" || typeof port.value !== "number") continue;
  const span = port.drifts ?? (port.unit === "%" ? 6 : 0);
  port.history = Array.from({ length: 48 }, (_, index) => round((port.value as number) + Math.sin(index / 5 + object.name.length) * span * 2 + Math.sin(index * 1.7) * span));
}
function round(value: number) { return Math.round(value * 10) / 10; }

/** The latest changes of what is not a number. Made up from what the value can be. */
export function earlierOf(port: Port): { at: number; text: string }[] {
  if (port.events) return port.events;
  const values = port.type === "boolean@1" ? [!port.value, port.value, !port.value] : (port.choices ?? []).filter((choice) => choice !== port.value).slice(0, 3);
  return [port.value, ...values].map((value, index) => ({ at: port.updated - index * 97 * 60_000, text: String(value) }));
}

/** Asks an object for a value. The object does it a moment later, as a lamp does. */
export function ask(port: Port, value: unknown) {
  port.asked = value;
  setTimeout(() => { port.value = value; port.asked = undefined; port.updated = Date.now(); if (typeof value === "number") port.history = [...port.history.slice(1), value]; }, 450);
}
export function run(port: Port) {
  port.result = "running";
  setTimeout(() => (port.result = "done"), 700);
  setTimeout(() => (port.result = undefined), 3500);
}
setInterval(() => {
  for (const object of objects) for (const port of object.ports) {
    if (!port.drifts || Math.random() < 0.6 || typeof port.value !== "number") continue;
    port.value = Math.max(port.unit === "dBm" ? -99 : 0, round(port.value + (Math.random() - 0.5) * port.drifts)); port.updated = Date.now(); port.history = [...port.history.slice(1), port.value as number];
  }
  const button = objects.find(({ id }) => id.endsWith("remote"))!.ports[Math.floor(Math.random() * 4)]!;
  if (Math.random() < 0.25) button.events = [{ at: Date.now(), text: Math.random() < 0.8 ? "pressed" : "held" }, ...button.events!].slice(0, 5);
}, 2000);
export const clock = reactive({ now: Date.now() });
setInterval(() => (clock.now = Date.now()), 1000);
export function since(at: number): string {
  const seconds = Math.max(0, Math.round((clock.now - at) / 1000));
  return seconds < 5 ? "now" : seconds < 60 ? `${seconds} s ago` : seconds < 3600 ? `${Math.floor(seconds / 60)} min ago` : `${Math.floor(seconds / 3600)} h ago`;
}
