import { classify, domainOf, type Attributes } from "./classify";
import { ReadOnlyConnection } from "./read-only-connection";

const address = process.env.HOME_ASSISTANT_ADDRESS;
const token = process.env.HOME_ASSISTANT_TOKEN;
if (!address || !token) {
  console.error("HOME_ASSISTANT_ADDRESS and HOME_ASSISTANT_TOKEN are missing. See README.md.");
  process.exit(1);
}
const seconds = Number(process.argv[2] ?? 60);
const showNames = process.argv.includes("--names");

type Entity = { state: string; attributes: Attributes; valueChanges: number; attributeChanges: number };
const entities = new Map<string, Entity>();
const count = (values: Iterable<string>) => {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
};
const print = (title: string, rows: [string, number | string][]) => {
  console.log(`\n${title}`);
  for (const [name, value] of rows) console.log(`  ${name.padEnd(44)} ${value}`);
};

const connection = await ReadOnlyConnection.open(address, token);
await connection.command("supported_features", { features: { coalesce_messages: 1 } });
const [config, registry, devices, areas] = await Promise.all([
  connection.command("get_config"),
  connection.command("config/entity_registry/list"),
  connection.command("config/device_registry/list"),
  connection.command("config/area_registry/list"),
]);

let initialBytes = 0;
let added = 0;
let removed = 0;
const allStatesReceived = Promise.withResolvers<void>();
const bytesBefore = connection.bytesReceived;
await connection.command("subscribe_entities", {}, (event) => {
  for (const [id, state] of Object.entries<any>(event.a ?? {})) {
    entities.set(id, { state: state.s, attributes: state.a, valueChanges: 0, attributeChanges: 0 });
    added++;
  }
  for (const [id, change] of Object.entries<any>(event.c ?? {})) {
    const entity = entities.get(id);
    if (!entity) continue;
    if (change["+"]?.s !== undefined) {
      entity.state = change["+"].s;
      entity.valueChanges++;
    } else entity.attributeChanges++;
    Object.assign(entity.attributes, change["+"]?.a);
    for (const name of change["-"]?.a ?? []) delete entity.attributes[name];
  }
  for (const id of event.r ?? []) {
    entities.delete(id);
    removed++;
  }
  if (!initialBytes) {
    initialBytes = connection.bytesReceived - bytesBefore;
    allStatesReceived.resolve();
  }
});
await allStatesReceived.promise;
const addedAtStart = added;
const bytesAtStart = connection.bytesReceived;

const registered = new Map<string, any>(registry.map((entry: any) => [entry.entity_id, entry]));
const deviceById = new Map<string, any>(devices.map((device: any) => [device.id, device]));
const areaSource = (id: string) => {
  const entry = registered.get(id);
  if (entry?.area_id) return "set on the entity";
  const device = deviceById.get(entry?.device_id);
  if (device?.area_id) return "from the device";
  if (deviceById.get(device?.parent_device_id)?.area_id) return "from the parent device";
  return "none";
};

print("Installation", [
  ["Version", connection.version],
  ["State", config.state],
  ["Entities with a state", entities.size],
  ["Entities in the registry", registry.length],
  ["Devices", devices.length],
  ["Areas", areas.length],
  ["Size of all states, bytes", initialBytes],
]);
print("Entities by domain", count([...entities.keys()].map(domainOf)));
print("Area", count([...entities.keys()].map(areaSource)));
print("Registry", [
  ["Has a state but is not registered", [...entities.keys()].filter((id) => !registered.has(id)).length],
  ["Disabled", registry.filter((entry: any) => entry.disabled_by).length],
  ["Hidden", registry.filter((entry: any) => entry.hidden_by).length],
  ["Diagnostic", registry.filter((entry: any) => entry.entity_category === "diagnostic").length],
  ["Configuration", registry.filter((entry: any) => entry.entity_category === "config").length],
]);
const all = [...entities];
print("No value now", count(all.map(([, { state }]) => state).filter((state) => state === "unavailable" || state === "unknown")));
print("Lights by what they can do", count(all.filter(([id]) => domainOf(id) === "light").map(([, { attributes }]) => (attributes.supported_color_modes ?? ["not given"]).join(" + "))));
const classified = all.map(([id, { state, attributes }]) => ({ id, ...classify(id, state, attributes) }));
print("Value type by the proposed rules", count(classified.map(({ valueType }) => valueType)));
print("Text, by domain", count(classified.filter(({ valueType }) => valueType === "string@1").map(({ id }) => domainOf(id))));
print("Value does not fit its value type", count(classified.filter(({ fits }) => !fits).map(({ id, valueType }) => (showNames ? `${id} ${valueType}` : `${domainOf(id)} ${valueType}`))));

const secretNames = /token|password|secret|api_key/i;
print("Attributes that may hold a secret, by domain", count(all.flatMap(([id, { attributes }]) => Object.entries(attributes).flatMap(([name, value]) => (secretNames.test(name) ? [`${domainOf(id)} ${name}`] : typeof value === "string" && /[?&](token|access_token|authSig)=/.test(value) ? [`${domainOf(id)} ${name} (inside an address)`] : [])))));

console.log(`\nReading changes for ${seconds} seconds`);
await Bun.sleep(seconds * 1000);
const sum = (pick: (entity: Entity) => number) => [...entities.values()].reduce((total, entity) => total + pick(entity), 0);
print("Changes", [
  ["Of the state", sum((entity) => entity.valueChanges)],
  ["Only of attributes", sum((entity) => entity.attributeChanges)],
  ["Bytes", connection.bytesReceived - bytesAtStart],
  ["Entities added", added - addedAtStart],
  ["Entities removed", removed],
]);
const busiest = [...entities].map(([id, entity]) => ({ id, changes: entity.valueChanges + entity.attributeChanges })).filter(({ changes }) => changes).sort((a, b) => b.changes - a.changes).slice(0, 10);
print("The ten that change most", busiest.map(({ id, changes }) => [showNames ? id : domainOf(id), changes]));
connection.close();
