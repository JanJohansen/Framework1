// PROTOTYPE. Made-up connections: who subscribes to objects of whom. In the real one, they follow from the addresses in `_subscriptions`,
// since the ID of an object begins with the name of its owner. Later, links between objects can be drawn in the same way.
import { computed, reactive } from "vue";
import { programs } from "./made-up.ts";

/** Something inside a program: a device in Home Assistant, or a script or flow in Flows. */
export interface Unit { id: string; program: string; name: string }
/** `from` and `to` are units, or programs that have none. `count` is how many objects. */
export interface Connection { from: string; to: string; count: number }

const unit = (program: string, id: string, name: string): Unit => ({ id: `${program}/${id}`, program, name });
export const units: Unit[] = [
  unit("home-assistant", "reading", "Reading lamp"), unit("home-assistant", "ceiling", "Kitchen ceiling"), unit("home-assistant", "hall", "Hall lamp"), unit("home-assistant", "porch", "Porch lamp"),
  unit("home-assistant", "motion", "Hall motion sensor"), unit("home-assistant", "meter", "Power meter"), unit("home-assistant", "washer", "Washing machine"), unit("home-assistant", "rest", "19 other devices"),
  unit("flow", "script-1", "Night script"), unit("flow", "hall", "Light in the hall"), unit("flow", "bell", "Doorbell"), unit("flow", "washer", "Washing is done"),
];
/** What is inside, in one word, and how many there are, also those that nobody uses. */
export const inside: Record<string, { word: string; all: number }> = { "home-assistant": { word: "devices", all: 146 }, flow: { word: "scripts", all: 6 } };

const connect = (from: string, to: string, count: number): Connection => ({ from, to, count });
const few = [
  ...["reading", "ceiling", "hall", "porch"].map((lamp) => connect(`home-assistant/${lamp}`, "browser-7f3a", 1)), connect("home-assistant/meter", "browser-7f3a", 2), connect("home-assistant/rest", "browser-7f3a", 40), connect("flow/script-1", "browser-7f3a", 2),
  ...["reading", "ceiling", "hall"].map((lamp) => connect(`home-assistant/${lamp}`, "kitchen-tablet", 1)), connect("home-assistant/rest", "kitchen-tablet", 27), connect("flow/script-1", "kitchen-tablet", 1),
  connect("home-assistant/washer", "phone", 2), connect("home-assistant/rest", "phone", 8), connect("front-door", "phone", 1), connect("flow/washer", "phone", 1),
  connect("home-assistant/meter", "wall-display", 2), connect("home-assistant/reading", "wall-display", 1),
  connect("home-assistant/motion", "flow/hall", 2), connect("home-assistant/hall", "flow/hall", 1), connect("home-assistant/reading", "flow/script-1", 1), connect("home-assistant/porch", "flow/script-1", 1), connect("front-door", "flow/bell", 1), connect("home-assistant/washer", "flow/washer", 1), connect("home-assistant/rest", "flow/script-1", 4),
];
const more = ["bedroom", "bathroom", "office", "garage", "attic"].flatMap((room, index) => [
  connect("home-assistant/rest", `${room}-tablet`, 3 + index * 2), connect(`${room}-plugin`, `${room}-tablet`, 2 + index * 2), connect(`${room}-sensor`, index % 2 ? "flow/hall" : `${room}-plugin`, 1 + (index % 2)), ...(index > 1 ? [connect(`${room}-plugin`, "browser-7f3a", index)] : []),
]);

export const programOf = (end: string) => end.split("/")[0]!;
/** The programs that have been opened, so that what is inside can be seen. */
export const opened = reactive(new Set<string>());
export const unitsOf = (program: string) => units.filter((one) => one.program === program);
/** Between what can be seen now. Those of a closed program are put together. */
export const connections = computed(() => {
  const shown = new Set(programs.value.filter(({ problem }) => !problem).map(({ name }) => name));
  const end = (id: string) => (opened.has(programOf(id)) ? id : programOf(id));
  const merged = new Map<string, Connection>();
  for (const { from, to, count } of [...few, ...more]) {
    if (!shown.has(programOf(from)) || !shown.has(programOf(to))) continue;
    const key = `${end(from)}>${end(to)}`;
    merged.set(key, { from: end(from), to: end(to), count: count + (merged.get(key)?.count ?? 0) });
  }
  return [...merged.values()];
});
/** For the panel: what lies behind one line, or behind everything between two programs. */
export const between = (from: string, to: string) => {
  const fits = (end: string, wanted: string) => end === wanted || programOf(end) === wanted;
  return [...few, ...more].filter((one) => fits(one.from, from) && fits(one.to, to));
};
/** The unit that each of the objects in the list on the left belongs to. */
export const unitOfObject: Record<string, string> = { "home-assistant/light.reading_lamp": "home-assistant/reading", "home-assistant/sensor.power": "home-assistant/meter", "flow/script-1": "flow/script-1", "front-door/bell": "front-door", "garden-sensor/air": "garden-sensor" };
export const nameOfEnd = (end: string) => units.find(({ id }) => id === end)?.name ?? programs.value.find(({ name }) => name === end)?.title ?? end;
