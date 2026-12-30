import { computed, reactive, ref } from "vue";

/* A made-up home, which all versions share. What is changed is only in memory. */

export interface Lamp { id: string; name: string; room: string; on: boolean; brightness: number; kelvin: number }
export const lamps = reactive<Lamp[]>([
  { id: "reading", name: "Reading lamp", room: "Living room", on: true, brightness: 50, kelvin: 2700 },
  { id: "floor", name: "Floor lamp", room: "Living room", on: true, brightness: 78, kelvin: 2200 },
  { id: "window", name: "Window lamp", room: "Living room", on: false, brightness: 40, kelvin: 3000 },
  { id: "worktop", name: "Worktop", room: "Kitchen", on: true, brightness: 100, kelvin: 4800 },
  { id: "table", name: "Dining table", room: "Kitchen", on: false, brightness: 60, kelvin: 2700 },
]);
export const outlets = reactive([
  { id: "desk", name: "Desk outlet", room: "Office", on: true, power: 42 },
  { id: "printer", name: "Printer outlet", room: "Office", on: false, power: 0 },
]);
export const climates = [
  { id: "living", name: "Living room", temperature: 21.5, humidity: 44 },
  { id: "kitchen", name: "Kitchen", temperature: 22.1, humidity: 51 },
  { id: "office", name: "Office", temperature: 19.8, humidity: 40 },
];
/** Two values of one hour each, for a day. */
export const warmth = [20.1, 20, 19.8, 19.7, 19.6, 19.8, 20.6, 21.4, 21.9, 22.1, 22, 21.8, 21.7, 21.9, 22.2, 22.6, 22.9, 22.7, 22.4, 22, 21.8, 21.6, 21.5, 21.5];
export const isWorking = warmth.map((value, hour) => hour > 0 && value > warmth[hour - 1]!);
export const pump = reactive({ name: "Heat pump", temperature: 21.5, running: false, mode: "Idle", wanted: 21 });
/** A lamp or a switch says "On" or "Off" to people. Every other boolean, and every output, is `true` or `false`. */
export const stateText = (on: boolean) => (on ? "On" : "Off");
export const lampText = (lamp: Lamp) => (lamp.on ? `On, ${lamp.brightness} %` : "Off");
export const onCount = computed(() => lamps.filter(({ on }) => on).length);
export const turnAllOff = () => lamps.forEach((lamp) => (lamp.on = false));

/** The colour of the light, from warm to cold. */
export function lightOf({ kelvin }: { kelvin: number }): string {
  const part = Math.round(Math.min(1, Math.max(0, (kelvin - 2200) / 4300)) * 100);
  return `color-mix(in oklab, #cfe3ff ${part}%, #ffb259)`;
}

export interface Port { key: string; name: string; group: "control" | "reading" | "setting"; type: "boolean" | "number" | "choice" | "color" | "call"; value?: any; unit?: string; min?: number; max?: number; choices?: string[]; hasInput: boolean; measured?: string; day?: number[] }
const reading = lamps[0]!;
const linked = (key: "on" | "brightness" | "kelvin") => ({ get value() { return reading[key]; }, set value(now: any) { (reading[key] as any) = now; } });
const define = (part: object, port: Omit<Port, "value">) => Object.defineProperties(port, Object.getOwnPropertyDescriptors(part)) as Port;
/** The ports of the reading lamp. */
export const ports = reactive<Port[]>([
  define(linked("on"), { key: "on", name: "On", group: "control", type: "boolean", hasInput: true, measured: "2 min ago", day: [1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1] }),
  define(linked("brightness"), { key: "brightness", name: "Brightness", group: "control", type: "number", unit: "%", min: 0, max: 100, hasInput: true, measured: "2 min ago", day: [30, 30, 0, 0, 0, 0, 0, 80, 80, 0, 0, 0, 0, 0, 0, 0, 90, 90, 80, 80, 60, 50, 50, 50] }),
  define(linked("kelvin"), { key: "kelvin", name: "Colour temperature", group: "control", type: "number", unit: "K", min: 2200, max: 6500, hasInput: true, measured: "3 h ago" }),
  { key: "color", name: "Colour", group: "control", type: "color", value: "#ffaa5a", hasInput: true, measured: "3 h ago" },
  { key: "identify", name: "Identify", group: "control", type: "call", hasInput: true },
  { key: "signal", name: "Signal strength", group: "reading", type: "number", value: -61, unit: "dBm", hasInput: false, measured: "1 min ago", day: [-61, -62, -61, -60, -61, -64, -66, -62, -61, -61, -60, -61, -61, -63, -61, -61, -62, -61, -61, -60, -61, -61, -62, -61] },
  { key: "available", name: "Available", group: "reading", type: "boolean", value: true, hasInput: false, measured: "just now" },
  { key: "onLevel", name: "On level", group: "setting", type: "number", value: 255, min: 1, max: 255, hasInput: true, measured: "20 min ago" },
  { key: "powerLevel", name: "Power-on level", group: "setting", type: "number", value: 200, min: 1, max: 255, hasInput: true, measured: "45 min ago" },
  { key: "transition", name: "Off transition time", group: "setting", type: "number", value: 1, unit: "s", min: 0, max: 10, hasInput: true, measured: "20 min ago" },
  { key: "behavior", name: "Power-on behaviour", group: "setting", type: "choice", value: "Previous", choices: ["On", "Off", "Previous"], hasInput: true, measured: "20 min ago" },
]);
export const portsIn = (group: Port["group"]) => ports.filter((port) => port.group === group);
export const outputText = ({ type, value, unit }: Port) => (type === "call" ? "" : `${value}${unit ? ` ${unit}` : ""}`);

const others = ["Garden climate, Sensor, Garden", "Garden lamp, Lamp, Garden", "Hall lamp, Lamp, Hall", "Heat pump, Heat pump, Cellar", "Kitchen speaker, Speaker, Kitchen", "Oven, Oven, Kitchen", "Doorbell, Doorbell, Hall", "Bathroom climate, Sensor, Bathroom", "Bedside lamp, Lamp, Bedroom"];
export const objects = [
  ...lamps.map(({ name, room }) => ({ name, type: "Lamp", room, isOnline: true })),
  ...outlets.map(({ name, room }) => ({ name, type: "Outlet", room, isOnline: true })),
  ...others.map((text) => text.split(", ")).map(([name, type, room]) => ({ name: name!, type: type!, room: room!, isOnline: name !== "Hall lamp" })),
].sort((first, second) => first.name.localeCompare(second.name));
export const anything = "All";
export const typeChoices = [anything, ...new Set(objects.map(({ type }) => type))].sort((a, b) => (a === anything ? -1 : b === anything ? 1 : a.localeCompare(b)));
export const roomChoices = [anything, ...new Set(objects.map(({ room }) => room))].sort((a, b) => (a === anything ? -1 : b === anything ? 1 : a.localeCompare(b)));
export const search = ref("");
export const wantedType = ref(anything);
export const wantedRoom = ref(anything);
export const found = computed(() => objects.filter(({ name, type, room }) => `${name} ${type} ${room}`.toLowerCase().includes(search.value.toLowerCase()) && [anything, type].includes(wantedType.value) && [anything, room].includes(wantedRoom.value)));

export const waiting = reactive([{ id: "phone", name: "Android, Chrome", code: "7K4-M2P", from: "192.168.1.44" }]);
export const clients = reactive([
  { id: "office", name: "Office computer", about: "Windows, Edge", seen: "Connected", isOwn: true, administrator: true, enabled: true },
  { id: "tablet", name: "Tablet in the hall", about: "Android, Chrome", seen: "Connected", isOwn: false, administrator: false, enabled: true },
  { id: "old", name: "Old laptop", about: "Windows, Firefox", seen: "2026-11-02 19:12", isOwn: false, administrator: false, enabled: false },
]);
export const removeClient = (id: string) => clients.splice(clients.findIndex((client) => client.id === id), 1);
export function approve(id: string) {
  const [client] = waiting.splice(waiting.findIndex((each) => each.id === id), 1);
  clients.push({ id, name: client!.name, about: client!.from, seen: "Connected", isOwn: false, administrator: false, enabled: true });
}
export const plugins = reactive([
  { id: "dashboard", icon: "dashboard", name: "Dashboards", about: "Pages of what you want to see and control", enabled: true, problem: "" },
  { id: "flow", icon: "flow", name: "Flows", about: "Links objects and scripts, so that things happen by themselves", enabled: true, problem: "" },
  { id: "history", icon: "chart", name: "History", about: "Shows what has been recorded", enabled: true, problem: "" },
  { id: "home-assistant", icon: "home", name: "Home Assistant", about: "Everything in Home Assistant as objects", enabled: true, problem: "" },
  { id: "teamspeak", icon: "voice", name: "TeamSpeak", about: "Who is on a server", enabled: true, problem: "The server does not answer" },
]);
