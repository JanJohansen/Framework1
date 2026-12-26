import { expect, test } from "bun:test";
import { isLastAdministrator, readClients, readPlugins, type ClientMatch, type PluginMatch } from "../src/ui/clients.ts";

function match(name: string, outputs: Record<string, unknown> = {}, description?: string): [string, ClientMatch] {
  const all = { waiting: false, administrator: false, disabled: false, connections: 1, ...outputs };
  const id = `client/${name}`;
  return [id, { id, type: ["client@1"], owner: "f1", online: true, description, outputs: Object.fromEntries(Object.entries(all).map(([output, value]) => [output, { value }])) }];
}

const read = (...matches: [string, ClientMatch][]) => readClients(Object.fromEntries(matches), new Set(["home-assistant"]));

test("clients are sorted by name, without the installed plugins, and those that wait for approval are apart", () => {
  const { waiting, approved } = read(
    match("tablet 10"),
    match("home-assistant"),
    match("new", { waiting: true, code: "482 913" }, "Edge on Windows"),
    match("Tablet 2", { administrator: true, connections: 2 }),
    match("phone", { disabled: true, connections: 0 }),
  );
  expect(waiting).toEqual([{ id: "client/new", name: "new", description: "Edge on Windows", code: "482 913", isAdministrator: false, isDisabled: false, connections: 1 }]);
  expect(approved.map(({ name }) => name)).toEqual(["phone", "Tablet 2", "tablet 10"]);
  expect(approved[1]).toMatchObject({ id: "client/Tablet 2", isAdministrator: true, isDisabled: false, connections: 2 });
  expect(approved[0]).toMatchObject({ isDisabled: true, connections: 0 });
});

test("the last administrator is the only one that is not disabled, whether it is connected or not", () => {
  const isLast = (name: string, ...matches: [string, ClientMatch][]) => {
    const { approved } = read(...matches);
    return isLastAdministrator(approved.find((client) => client.name === name)!, approved);
  };
  const first = match("first", { administrator: true, connections: 0 });
  expect(isLast("first", first, match("second"))).toBe(true);
  expect(isLast("second", first, match("second"))).toBe(false);
  expect(isLast("first", first, match("second", { administrator: true, connections: 0 }))).toBe(false);
  expect(isLast("first", first, match("second", { administrator: true, disabled: true }))).toBe(true);
  // Nobody would lose anything by what happens to it.
  expect(isLast("second", first, match("second", { administrator: true, disabled: true }))).toBe(false);
});

const plugin = (name: string, title: string, others: Pick<PluginMatch, "calls" | "outputs"> = { outputs: {} }): [string, PluginMatch] => [`plugin/${name}`, { id: `plugin/${name}`, type: ["plugin@1"], name: title, owner: "f1", online: true, ...others }];

test("a plugin that has no call for it cannot be disabled", () => {
  const plugins = readPlugins(
    Object.fromEntries([
      plugin("lamps", "Lamps", { calls: { setDisabled: {} }, outputs: { disabled: { value: true } } }),
      plugin("admin", "Admin", { calls: {}, outputs: { disabled: { value: false }, error: { value: ["It fell"] } } }),
    ]),
    {},
  );
  expect(plugins).toEqual([
    { id: "plugin/admin", title: "Admin", configured: [], isDisabled: false, canBeDisabled: false, problems: ["It fell"], health: "problem" },
    { id: "plugin/lamps", title: "Lamps", configured: [], isDisabled: true, canBeDisabled: true, problems: [], health: "disabled" },
  ]);
});

test("a plugin that says nothing is well", () => {
  expect(readPlugins(Object.fromEntries([plugin("hue", "Hue"), plugin("flow", "Flows", { outputs: { error: { value: [] } } })]), {}).map(({ health }) => health)).toEqual(["well", "well"]);
});

test("a plugin has the configuration of its own objects, also while it is not running", () => {
  const object = (id: string, name?: string) => [id, { id, name, type: ["plugin-configuration@1"], owner: id.split("/")[0]!, online: false, outputs: {} }] as const;
  const plugins = readPlugins(Object.fromEntries([plugin("flow", "Flows"), plugin("hue", "Hue")]), Object.fromEntries([object("hue/bridge-10", "Bridge 10"), object("hue/bridge-9", "Bridge 9"), object("flow/engine")]));
  expect(plugins.map(({ configured }) => configured)).toEqual([[{ id: "flow/engine", name: "flow/engine" }], [{ id: "hue/bridge-9", name: "Bridge 9" }, { id: "hue/bridge-10", name: "Bridge 10" }]]);
});
