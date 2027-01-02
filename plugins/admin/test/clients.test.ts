import { expect, test } from "bun:test";
import { aboutClient, type ClientMatch, groupUnused, idFrom, isLastAdministrator, lookedAgainText, type PluginMatch, readAvailable, readClients, readPlugins } from "../src/ui/clients.ts";

function match(name: string, outputs: Record<string, unknown> = {}, description?: string): [string, ClientMatch] {
  const all = { waiting: false, role: "role/guest", disabled: false, connections: 1, ...outputs };
  const id = `client/${name}`;
  return [id, { id, type: ["client@1"], owner: "f1", online: true, description, outputs: Object.fromEntries(Object.entries(all).map(([output, value]) => [output, { value }])) }];
}

const read = (...matches: [string, ClientMatch][]) => readClients(Object.fromEntries(matches), new Set(["home-assistant"]));

test("clients are sorted by name, without the installed plugins, and those that wait for approval or are refused are apart", () => {
  const { waiting, refused, approved } = read(
    match("tablet 10"),
    match("home-assistant"),
    match("new", { waiting: true, code: "482 913" }, "Edge on Windows"),
    match("Tablet 2", { role: "role/administrator", connections: 2 }),
    match("phone", { disabled: true, connections: 0 }),
    match("stranger", { waiting: true, refused: true }),
  );
  expect(refused.map(({ name }) => name)).toEqual(["stranger"]);
  expect(waiting).toEqual([{ id: "client/new", name: "new", title: "new", description: "Edge on Windows", code: "482 913", isBrowser: false, role: "role/guest", isAdministrator: false, isDisabled: false, connections: 1 }]);
  expect(approved.map(({ name }) => name)).toEqual(["phone", "Tablet 2", "tablet 10"]);
  expect(approved[1]).toMatchObject({ id: "client/Tablet 2", isAdministrator: true, isDisabled: false, connections: 2 });
  expect(approved[0]).toMatchObject({ isDisabled: true, connections: 0 });
});

test("the last administrator is the only one that is not disabled, whether it is connected or not", () => {
  const isLast = (name: string, ...matches: [string, ClientMatch][]) => {
    const { approved } = read(...matches);
    return isLastAdministrator(approved.find((client) => client.name === name)!, approved);
  };
  const first = match("first", { role: "role/administrator", connections: 0 });
  expect(isLast("first", first, match("second"))).toBe(true);
  expect(isLast("second", first, match("second"))).toBe(false);
  expect(isLast("first", first, match("second", { role: "role/administrator", connections: 0 }))).toBe(false);
  expect(isLast("first", first, match("second", { role: "role/administrator", disabled: true }))).toBe(true);
  // An AI agent is an administrator, but approves nobody.
  const browser = match("first", { role: "role/administrator", type: "browser" });
  expect(isLast("first", browser, match("agent", { role: "role/administrator", type: "device" }))).toBe(true);
  expect(isLast("agent", browser, match("agent", { role: "role/administrator", type: "device" }))).toBe(false);
  // Nobody would lose anything by what happens to it.
  expect(isLast("second", first, match("second", { role: "role/administrator", disabled: true }))).toBe(false);
});

test("clients that are not connected are grouped by the computer that their browser is on, with those that were used longest ago first", () => {
  const browser = (name: string, address: string | undefined, lastConnected: number | undefined, outputs = {}) => match(name, { type: "browser", connections: 0, networkAddress: address, lastConnected, ...outputs });
  const { approved } = read(
    browser("own", "192.168.1.5", 90, { connections: 2 }),
    browser("newer", "192.168.1.5", 80),
    browser("older", "192.168.1.5", 20),
    browser("phone", "192.168.1.9", 10),
    browser("in use", "192.168.1.9", 95, { connections: 1 }),
    browser("ancient", undefined, undefined),
    match("sensor", { type: "device", connections: 0, networkAddress: "192.168.1.5", lastConnected: 5 }),
  );
  const own = approved.find(({ name }) => name === "own");
  expect(groupUnused(approved, own).map(({ title, clients }) => [title, clients.map(({ name }) => name)])).toEqual([
    ["Browsers on this computer, 192.168.1.5", ["older", "newer"]],
    ["Browsers on 192.168.1.9", ["phone"]],
    ["Browsers on a computer that is not known", ["ancient"]],
    ["Programs and devices", ["sensor"]],
  ]);
});

test("neither one's own browser nor the last administrator is among those that can be removed", () => {
  const { approved } = read(match("own", { type: "browser", connections: 0 }), match("boss", { role: "role/administrator", connections: 0 }));
  expect(groupUnused(approved, approved.find(({ name }) => name === "own"))).toEqual([]);
});

const plugin = (name: string, title: string, others: Pick<PluginMatch, "calls" | "outputs"> = { outputs: {} }): [string, PluginMatch] => [`plugin/${name}`, { id: `plugin/${name}`, type: ["plugin@1"], name: title, owner: "f1", online: true, ...others }];

test("a plugin that has no call for it cannot be disabled", () => {
  const plugins = readPlugins(
    Object.fromEntries([
      plugin("lamps", "Lamps", { calls: { setDisabled: {}, remove: {} }, outputs: { disabled: { value: true }, version: { value: "1.2.0" }, icon: { value: "data:x" } } }),
      plugin("admin", "Admin", { calls: {}, outputs: { disabled: { value: false }, error: { value: ["It fell"] } } }),
    ]),
    {},
  );
  expect(plugins).toEqual([
    { id: "plugin/admin", name: "admin", title: "Admin", configured: [], isDisabled: false, canBeDisabled: false, canBeRemoved: false, canHaveMore: false, problems: ["It fell"], health: "problem" },
    { id: "plugin/lamps", name: "lamps", title: "Lamps", configured: [], version: "1.2.0", icon: "data:x", isDisabled: true, canBeDisabled: true, canBeRemoved: true, canHaveMore: false, problems: [], health: "disabled" },
  ]);
});

test("a plugin whose folder is gone is missing, whether or not it is disabled", () => {
  const plugins = readPlugins(Object.fromEntries([plugin("hue", "Hue", { outputs: { missing: { value: true }, disabled: { value: true }, error: { value: ["Its folder is gone"] } } })]), {});
  expect(plugins[0]).toMatchObject({ health: "missing", problems: ["Its folder is gone"] });
});

test("the ID of another instance follows its title", () => {
  expect(idFrom("home-assistant", "Summer house")).toBe("home-assistant-summer-house");
  expect(idFrom("home-assistant", "Home Assistant på øen, 2. sal")).toBe("home-assistant-paa-oeen-2-sal");
  expect(idFrom("hue", " Café! ")).toBe("hue-cafe");
  expect(idFrom("hue", "")).toBe("hue");
});

test("the plugins that can be added come before those that cannot", () => {
  const found = (title: string, problem?: string) => ({ name: title, title, folder: "", problem });
  expect(readAvailable([found("Wolf"), found("Ant", "It is made for a farm"), found("bear")]).map(({ title }) => title)).toEqual(["bear", "Wolf", "Ant"]);
});

test("a plugin that says nothing is well", () => {
  expect(readPlugins(Object.fromEntries([plugin("hue", "Hue"), plugin("flow", "Flows", { outputs: { error: { value: [] } } })]), {}).map(({ health }) => health)).toEqual(["well", "well"]);
});

test("a plugin has the configuration of its own objects, also while it is not running", () => {
  const object = (id: string, name?: string) => [id, { id, name, type: ["plugin-configuration@1"], owner: id.split("/")[0]!, online: false, outputs: {} }] as const;
  const plugins = readPlugins(Object.fromEntries([plugin("flow", "Flows"), plugin("hue", "Hue")]), Object.fromEntries([object("hue/bridge-10", "Bridge 10"), object("hue/bridge-9", "Bridge 9"), object("flow/engine")]));
  expect(plugins.map(({ configured }) => configured)).toEqual([[{ id: "flow/engine", name: "flow/engine" }], [{ id: "hue/bridge-9", name: "Bridge 9" }, { id: "hue/bridge-10", name: "Bridge 10" }]]);
});

test("a client is shown by the name that it has been given, then by what its browser says, and otherwise by its ID", () => {
  const named = ([id, client]: [string, ClientMatch], name: string): [string, ClientMatch] => [id, { ...client, name }];
  const { approved } = read(
    named(match("browser-1", { type: "browser" }, "SM-X200, Chrome"), "Kitchen tablet"),
    match("browser-2", { type: "browser" }, "Windows, Edge"),
    match("agent-claude", { type: "device", networkAddress: "127.0.0.1" }, "The AI agent Claude"),
    match("browser-3", { type: "browser", networkAddress: "192.168.1.9" }),
  );
  expect(approved.map((client) => [client.title, aboutClient(client)])).toEqual([
    // The address is that of the plugin MCP, and says nothing about the agent.
    ["agent-claude", "The AI agent Claude"],
    ["browser-3", "192.168.1.9"],
    ["Kitchen tablet", "browser-1, SM-X200, Chrome"],
    ["Windows, Edge", "browser-2"],
  ]);
  expect(approved.map(({ givenName }) => givenName)).toEqual([undefined, undefined, "Kitchen tablet", undefined]);
});

test("Admin says what came of looking for plugins again, also when that is nothing", () => {
  expect(lookedAgainText({ found: [], changed: [], gone: [] })).toBe("Nothing new was found");
  expect(lookedAgainText({ found: ["Wolf", "Bear"], changed: ["Lion"], gone: ["Owl"] })).toBe("Found Bear and Wolf. Lion has changed. The folder of Owl is gone");
});
