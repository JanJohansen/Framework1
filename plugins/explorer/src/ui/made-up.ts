// PROTOTYPE. A made-up home: who is connected, what they own and subscribe to, and traffic that changes every second.
import { computed, onUnmounted, reactive, ref } from "vue";

export type Kind = "plugin" | "browser" | "device";
export type PartKind = "state" | "on-demand" | "event";
export interface Part { name: string; kind: PartKind; value?: string }
export interface MadeUpObject { id: string; name: string; type: string; owner: string; parts: Part[] }
export interface Program {
  name: string; title: string; kind: Kind; owns: number; subscriptions: number;
  /** Missing for one that is connected as it should be. */
  problem?: string; isAway?: boolean;
  /** Usual messages per second: from the program to F1, and from F1 to the program. */
  usual: [number, number];
  up: number; down: number; history: { up: number; down: number }[];
}

const program = (name: string, title: string, kind: Kind, owns: number, subscriptions: number, usual: [number, number], more: Partial<Program> = {}): Program =>
  ({ name, title, kind, owns, subscriptions, usual, up: 0, down: 0, history: [], ...more });

const few = [
  program("home-assistant", "Home Assistant", "plugin", 962, 0, [38, 0.3]),
  program("flow", "Flows", "plugin", 14, 11, [4, 6]),
  program("heating", "Heating", "plugin", 0, 0, [0, 0], { problem: "Not running. F1 tries again in 8 seconds" }),
  program("browser-7f3a", "This browser", "browser", 0, 48, [0.2, 21]),
  program("kitchen-tablet", "Kitchen tablet", "browser", 0, 31, [0.1, 9]),
  program("phone", "Phone", "browser", 0, 12, [0, 2]),
  program("front-door", "Front door", "device", 1, 0, [0.2, 0]),
  program("garden-sensor", "Garden sensor", "device", 1, 0, [0.1, 0]),
  program("wall-display", "Wall display", "device", 0, 3, [0, 1.5]),
];
const away = [
  program("old-phone", "Old phone", "browser", 0, 0, [0, 0], { isAway: true, problem: "Not connected since Sunday" }),
  program("guest-laptop", "Guest laptop", "browser", 0, 0, [0, 0], { isAway: true, problem: "Not connected since 3 December" }),
];
const more = ["Bedroom", "Bathroom", "Office", "Garage", "Attic"].flatMap((room, index) => [
  program(`${room.toLowerCase()}-tablet`, `${room} tablet`, "browser", 0, 5 + index * 4, [0.1, 1 + index * 2]),
  program(`${room.toLowerCase()}-sensor`, `${room} sensor`, "device", 2, 0, [0.5, 0]),
  program(`${room.toLowerCase()}-plugin`, `${room} plugin`, "plugin", 6 + index * 7, index, [1 + index, index / 2]),
]);

export const objects: MadeUpObject[] = [
  { id: "home-assistant/light.reading_lamp", name: "Reading lamp", type: "dimmable-light@1", owner: "home-assistant", parts: [{ name: "on", kind: "state", value: "true" }, { name: "brightness", kind: "state", value: "62 %" }, { name: "attributes", kind: "on-demand" }] },
  { id: "home-assistant/sensor.power", name: "Power of the house", type: "home-assistant.entity@1", owner: "home-assistant", parts: [{ name: "state", kind: "state", value: "812 W" }, { name: "attributes", kind: "on-demand" }] },
  { id: "flow/script-1", name: "Night script", type: "flow.script@1", owner: "flow", parts: [{ name: "running", kind: "state", value: "true" }, { name: "log", kind: "event" }] },
  { id: "front-door/bell", name: "Doorbell", type: "doorbell@1", owner: "front-door", parts: [{ name: "pressed", kind: "event" }, { name: "battery", kind: "state", value: "84 %" }] },
  { id: "garden-sensor/air", name: "Garden air", type: "thermometer@1", owner: "garden-sensor", parts: [{ name: "temperature", kind: "state", value: "2.5 °C" }] },
];

/** Who subscribes to which parts. The buttons in the panel change it. */
export const subscribed = reactive<Record<string, Record<string, string[]>>>({
  "home-assistant/light.reading_lamp": { "browser-7f3a": ["on", "brightness"], "kitchen-tablet": ["on"], flow: ["on"], "wall-display": ["on"] },
  "home-assistant/sensor.power": { "browser-7f3a": ["state"], "wall-display": ["state"] },
  "flow/script-1": { "browser-7f3a": ["running", "log"], "kitchen-tablet": ["log"] },
  "front-door/bell": { flow: ["pressed"], phone: ["battery"] },
  "garden-sensor/air": {},
});

export function toggle(object: string, client: string, part: string) {
  const clients = subscribed[object]!;
  const parts = clients[client] ?? [];
  const next = parts.includes(part) ? parts.filter((other) => other !== part) : [...parts, part];
  if (next.length > 0) clients[client] = next;
  else delete clients[client];
}

/** Whether the owner sends the part now. A normal state is always sent. */
export const isSent = (object: MadeUpObject, part: Part) => part.kind === "state" || Object.values(subscribed[object.id]!).some((parts) => parts.includes(part.name));
export const whySent = (object: MadeUpObject, part: Part) => (part.kind === "state" ? "always sent" : isSent(object, part) ? "sent, because somebody subscribes" : "not sent, nobody subscribes");

export const showsAway = ref(false);
export const isLarge = ref(new URLSearchParams(location.search).has("many"));
const all = reactive([...few, ...away, ...more]);
export const programs = computed(() => all.filter((one) => (!one.isAway || showsAway.value) && (isLarge.value || !more.some(({ name }) => name === one.name))));
export const programCalled = (name: string) => all.find((one) => one.name === name)!;

function measure() {
  const around = (usual: number) => (usual === 0 ? 0 : Math.max(0, Math.round(usual * (0.6 + Math.random() * 0.9) + (Math.random() < 0.08 ? usual * 2 : 0) - (usual < 1 ? Math.random() : 0))));
  for (const one of all) {
    one.up = around(one.usual[0]);
    one.down = around(one.usual[1]);
    one.history = [...one.history, { up: one.up, down: one.down }].slice(-40);
  }
}
for (let second = 0; second < 40; second++) measure();

export function useTraffic() {
  const timer = setInterval(measure, 1000);
  onUnmounted(() => clearInterval(timer));
}
export const total = computed(() => programs.value.reduce((sum, { up, down }) => sum + up + down, 0));
