import { expect, test } from "bun:test";
import { programsOf, type ClientFacts, type PluginFacts } from "../src/ui/programs.ts";

/** A client that is connected, with nothing else, unless the test says otherwise. */
function client(id: string, changes: Partial<ClientFacts> = {}): ClientFacts {
  return { id, type: "device", connections: 1, subscriptions: [], requests: [], ...changes };
}

function plugin(name: string, changes: Partial<PluginFacts> = {}): PluginFacts {
  return { name, title: name, hasServer: true, disabled: false, errors: [], ...changes };
}

const none = () => 0;

test("programs are grouped into plugins, browsers and devices, sorted by name", () => {
  const groups = programsOf(
    [client("client/kitchen-tablet"), client("client/browser-2", { type: "browser" }), client("client/hue", { type: "plugin" }), client("client/bedroom", { type: "browser" })],
    [plugin("hue", { title: "Home Assistant" })],
    none,
    false,
  );
  expect(groups.plugins.map(({ name, type }) => [name, type])).toEqual([["Home Assistant", "plugin"]]);
  expect(groups.browsers.map(({ name }) => name)).toEqual(["bedroom", "browser-2"]);
  expect(groups.devices.map(({ name }) => name)).toEqual(["kitchen-tablet"]);
});

test("a plugin with only UI has no card, even when F1 has a client for it", () => {
  const groups = programsOf([client("client/ui-only", { type: "plugin" })], [plugin("ui-only", { hasServer: false })], none, true);
  expect(groups.plugins).toEqual([]);
});

test("a plugin with a server that should run, and is not connected, is shown and marked with its errors", () => {
  const groups = programsOf(
    [client("client/hue", { type: "plugin", connections: 0 })],
    [plugin("hue", { errors: ["The plugin did not connect"] })],
    none,
    false,
  );
  expect(groups.plugins).toEqual([
    expect.objectContaining({ id: "client/hue", isConnected: false, isMissing: true, errors: ["The plugin did not connect"] }),
  ]);
});

test("a plugin that has never connected is still shown as missing, but not when it is disabled", () => {
  expect(programsOf([], [plugin("hue")], none, false).plugins).toEqual([expect.objectContaining({ name: "hue", isMissing: true })]);
  expect(programsOf([], [plugin("hue", { disabled: true })], none, false).plugins).toEqual([]);
});

test("the programs that are not connected are hidden, and counted, until the switch shows them", () => {
  const clients = [client("client/tablet", { connections: 0 }), client("client/phone", { connections: 2 })];
  const hidden = programsOf(clients, [], none, false);
  expect(hidden.devices.map(({ name }) => name)).toEqual(["phone"]);
  expect(hidden.hiddenCount).toBe(1);
  expect(programsOf(clients, [], none, true).devices.map(({ name }) => name)).toEqual(["phone", "tablet"]);
});

test("a disabled plugin is shown only with those that are not connected", () => {
  const plugins = [plugin("hue", { disabled: true, hasServer: true })];
  const clients = [client("client/hue", { type: "plugin", connections: 0, disabled: true })];
  expect(programsOf(clients, plugins, none, false).plugins).toEqual([]);
  expect(programsOf(clients, plugins, none, true).plugins).toEqual([expect.objectContaining({ isDisabled: true, isConnected: false })]);
});

test("clients that wait for approval are not shown", () => {
  expect(programsOf([client("client/new", { waiting: true })], [], none, true)).toEqual({ plugins: [], browsers: [], devices: [], hiddenCount: 0 });
});

test("a card counts the objects its program owns, and its subscriptions and requests when it is connected", () => {
  const groups = programsOf(
    [
      client("client/tablet", {
        subscriptions: ["hue/lamp-1:outputs.on", "query/IDX-1"],
        requests: [{ address: "hue/lamp-1:inputs.on", ts: 3 }],
      }),
      client("client/old", { connections: 0, subscriptions: ["hue/lamp-1"] }),
    ],
    [],
    (name) => (name === "tablet" ? 4 : 0),
    true,
  );
  expect(groups.devices).toEqual([
    expect.objectContaining({ id: "client/old", subscriptions: [] }),
    expect.objectContaining({
      id: "client/tablet",
      ownedCount: 4,
      subscriptions: ["hue/lamp-1:outputs.on", "query/IDX-1"],
      requests: [{ address: "hue/lamp-1:inputs.on", ts: 3 }],
    }),
  ]);
});

test("a connected program has the traffic per second that F1 sends it, and a program that is not connected has none", () => {
  const traffic = { from: { messages: 1, bytes: 20 }, to: { messages: 3, bytes: 90 } };
  const groups = programsOf(
    [client("client/tablet", { traffic }), client("client/old", { connections: 0, traffic })],
    [],
    none,
    true,
  );
  expect(groups.devices).toEqual([expect.objectContaining({ id: "client/old", traffic: undefined }), expect.objectContaining({ id: "client/tablet", traffic })]);
});

test("a browser that nobody has given a name is called what it says about itself", () => {
  const { browsers, devices } = programsOf([client("client/browser-1", { type: "browser", description: "Windows, Edge" }), client("client/agent", { description: "An agent" })], [], none, false);
  expect([...browsers, ...devices].map(({ name }) => name)).toEqual(["Windows, Edge", "agent"]);
});

test("a client that has been given a name is called that", () => {
  const { browsers } = programsOf([client("client/browser-1", { type: "browser", name: "Kitchen tablet" })], [], none, false);
  expect(browsers.map(({ name, id }) => [name, id])).toEqual([["Kitchen tablet", "client/browser-1"]]);
});
