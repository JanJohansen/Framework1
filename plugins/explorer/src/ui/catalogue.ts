// PROTOTYPE. About 1,000 made-up objects for the table, with the numbers of a real home: 816 entities and 146 devices in Home Assistant.
import { computed, reactive, ref } from "vue";
import { objects as examples, programCalled, programs, subscribed, type PartKind } from "./made-up.ts";
import { unitOfObject } from "./connections.ts";

export interface Output { name: string; kind: PartKind; value?: string; /** Seconds since it changed. */ age?: number }
export interface CatalogueObject {
  id: string; name: string; types: string[]; owner: string; tags: Record<string, string[]>; isOnline: boolean;
  description?: string; error?: string; outputs: Output[]; inputs: string[]; calls: string[];
}

/** The same home each time. */
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <Item>(items: readonly Item[]): Item => items[Math.floor(random() * items.length)]!;
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "_");
const state = (name: string, value: string): Output => ({ name, kind: "state", value, age: Math.floor(random() ** 3 * 90_000) + 2 });
const attributes: Output = { name: "attributes", kind: "on-demand" };
const rooms = ["Living room", "Kitchen", "Hall", "Bedroom", "Bathroom", "Office", "Garage", "Attic", "Garden"];
const all: CatalogueObject[] = [];
const add = (one: Partial<CatalogueObject> & Pick<CatalogueObject, "id" | "name" | "types" | "owner">) => void all.push({ tags: {}, isOnline: true, outputs: [], inputs: [], calls: [], ...one });

type Kind = [name: string, integration: string, count: number];
const kinds: Kind[] = [["lamp", "hue", 38], ["motion sensor", "zha", 16], ["thermometer", "zha", 18], ["outlet", "tasmota", 22], ["window sensor", "zha", 20], ["speaker", "sonos", 7], ["radiator", "netatmo", 9], ["camera", "unifi", 4], ["machine", "mqtt", 12]];
const names = new Map<string, number>();
for (const [kind, integration, count] of kinds) {
  for (let index = 0; index < count; index++) {
    const isExample = kind === "lamp" && index === 0;
    const room = isExample ? "Living room" : pick(rooms);
    const base = isExample ? "Reading lamp" : `${room} ${kind}`;
    const number = (names.get(base) ?? 0) + 1;
    names.set(base, number);
    const name = number > 1 ? `${base} ${number}` : base;
    const device = `home-assistant/device/${Math.floor(random() * 0xffffffff).toString(16).padStart(8, "0")}`;
    const isOnline = random() > 0.03;
    const error = isOnline ? undefined : "Home Assistant has no contact with it";
    const tags = { room: [room], integration: [integration] };
    add({ id: device, name, types: ["home-assistant.device@1"], owner: "home-assistant", tags, outputs: [state("manufacturer", pick(["Signify", "IKEA", "Aqara", "Shelly"])), state("model", `M-${100 + index}`), state("softwareVersion", "1.122.2")] });
    const entity = (domain: string, suffix: string, types: string[], outputs: Output[], inputs: string[] = []) =>
      add({ id: `home-assistant/${domain}.${slug(name)}${suffix && `_${slug(suffix)}`}`, name: suffix ? `${name} ${suffix}` : name, types: [...types, "home-assistant.entity@1"], owner: "home-assistant", error, tags: { ...tags, device: [name], domain: [domain], "device-id": [device] }, outputs: [...outputs, attributes], inputs: isOnline ? inputs : [] });
    if (kind === "lamp") entity("light", "", ["dimmable-light@1", "light@1", "switchable@1"], [state("on", isExample || random() > 0.6 ? "true" : "false"), state("brightness", isExample ? "62 %" : `${Math.floor(random() * 100)} %`)], ["on", "brightness"]);
    else if (kind === "outlet") entity("switch", "", ["switchable@1"], [state("on", random() > 0.5 ? "true" : "false")]);
    else entity(kind.includes("sensor") ? "binary_sensor" : "sensor", "", [], [state("state", kind === "thermometer" ? `${(17 + random() * 7).toFixed(1)} °C` : random() > 0.8 ? "true" : "false")]);
    for (const [suffix, value] of [["battery", `${Math.floor(20 + random() * 80)} %`], ["signal", `-${40 + Math.floor(random() * 50)} dBm`], ["last seen", "today, 14:32"], ["update", "false"]] as const) entity(suffix === "update" ? "update" : "sensor", suffix, [], [state("state", value)]);
  }
}
add({ id: "home-assistant/sensor.power", name: "Power of the house", types: ["home-assistant.entity@1"], owner: "home-assistant", tags: { domain: ["sensor"], integration: ["mqtt"] }, outputs: [state("state", "812 W"), attributes] });
for (let index = 1; all.length < 962; index++) add({ id: `home-assistant/automation.rule_${index}`, name: `Automation ${index}`, types: ["switchable@1", "home-assistant.entity@1"], owner: "home-assistant", tags: { domain: ["automation"], integration: ["automation"] }, outputs: [state("on", "true"), attributes] });

["Night script", "Light in the hall", "Doorbell flow", "Washing is done", "Morning flow", "Holiday lights"].forEach((name, index) => add({ id: `flow/script-${index + 1}`, name, types: ["flow.script@1"], owner: "flow", description: index === 0 ? "Turns everything off when the house is asleep" : undefined, outputs: [state("running", "true"), { name: "log", kind: "event" }], calls: ["start", "stop"] }));
for (let index = 1; index <= 8; index++) add({ id: `flow/link-${index}`, name: `Link ${index}`, types: ["link@1"], owner: "flow" });
add({ id: "front-door/bell", name: "Doorbell", types: ["doorbell@1"], owner: "front-door", tags: { room: ["Hall"] }, outputs: [{ name: "pressed", kind: "event" }, state("battery", "84 %")], calls: ["unlock"] });
add({ id: "garden-sensor/air", name: "Garden air", types: ["thermometer@1"], owner: "garden-sensor", tags: { room: ["Garden"] }, outputs: [state("temperature", "2.5 °C")] });
for (const [name, title] of [["home-assistant", "Home Assistant"], ["flow", "Flows"], ["heating", "Heating"], ["lamps", "Lamps"], ["admin", "Admin"], ["explorer", "Explorer"]] as const) add({ id: `plugin/${name}`, name: title, types: ["plugin@1"], owner: "f1", error: name === "heating" ? "The process stopped with code 1. F1 tries again in 8 seconds" : undefined, outputs: [state("disabled", "false")], calls: name === "admin" ? [] : ["setDisabled"] });
for (const { name, title, isAway, problem } of programs.value) add({ id: `client/${name}`, name: title, types: ["client@1"], owner: "f1", outputs: [state("waiting", "false"), state("administrator", String(name === "browser-7f3a")), state("connections", isAway || problem ? "0" : "1"), { name: "_subscriptions", kind: "on-demand" }, { name: "_traffic", kind: "on-demand" }, { name: "_requests", kind: "on-demand" }], calls: ["approve", "setAdministrator", "setDisabled", "withdraw"] });
for (const type of [...new Set(all.flatMap(({ types }) => types)), "type@1"]) add({ id: `type/${type}`, name: type, types: ["type@1"], owner: "f1", description: "Describes the ports of every object with this type" });

export const catalogue = all.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
export const byId = new Map(catalogue.map((one) => [one.id, one]));
export const ownerTitle = (owner: string) => (owner === "f1" ? "F1 itself" : programCalled(owner).title);
/** The lamps view of this browser follows every lamp. */
for (const { id, types } of catalogue) if (types.includes("light@1")) subscribed[id] ??= { "browser-7f3a": ["on", "brightness"] };
/** What the drawings need to know of any object. The examples are the ones that can be played with. */
export function drawable(id: string | undefined) {
  const example = examples.find((one) => one.id === id);
  const found = byId.get(id ?? "");
  if (example || !found || found.owner === "f1") return example;
  subscribed[found.id] ??= {};
  unitOfObject[found.id] ??= found.owner;
  return { id: found.id, name: found.name, type: found.types[0]!, owner: found.owner, parts: found.outputs };
}

/** What the user has chosen on the left. Values of one group are alternatives, and all groups must fit. */
export const chosen = reactive<Record<string, string[]>>({});
export const search = ref("");
export const groups = [{ name: "Owner", key: "owner" }, { name: "Type", key: "type" }, { name: "Room", key: "room" }, { name: "Integration", key: "integration" }, { name: "Domain", key: "domain" }];
const valuesOf = (one: CatalogueObject, key: string) => (key === "owner" ? [one.owner] : key === "type" ? one.types : (one.tags[key] ?? []));
const textOf = new Map(catalogue.map((one) => [one.id, [one.name, one.id, ownerTitle(one.owner), ...one.types, ...Object.values(one.tags).flat()].join(" ").toLowerCase()]));
const fits = (one: CatalogueObject, except?: string) => groups.every(({ key }) => key === except || !chosen[key]?.length || valuesOf(one, key).some((value) => chosen[key]!.includes(value)));
const words = computed(() => search.value.toLowerCase().split(/\s+/).filter(Boolean));
const found = computed(() => {
  const all = catalogue.filter(({ id }) => words.value.every((word) => textOf.get(id)!.includes(word)));
  const inName = ({ name }: CatalogueObject) => words.value.every((word) => name.toLowerCase().includes(word));
  return words.value.length === 0 ? all : [...all.filter(inName), ...all.filter((one) => !inName(one))];
});
export const shown = computed(() => found.value.filter((one) => fits(one)));
/** How many there would be with each value, given what is chosen in the other groups. */
export const choices = computed(() => groups.map((group) => {
  const counts = new Map<string, number>((chosen[group.key] ?? []).map((value) => [value, 0]));
  for (const one of found.value) if (fits(one, group.key)) for (const value of valuesOf(one, group.key)) counts.set(value, (counts.get(value) ?? 0) + 1);
  return { ...group, values: [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count) };
}));
export function choose(key: string, value: string) {
  const values = chosen[key] ?? [];
  chosen[key] = values.includes(value) ? values.filter((other) => other !== value) : [...values, value];
}
export function clear() {
  for (const { key } of groups) chosen[key] = [];
  search.value = "";
}
export const isFiltered = computed(() => search.value !== "" || groups.some(({ key }) => chosen[key]?.length));
