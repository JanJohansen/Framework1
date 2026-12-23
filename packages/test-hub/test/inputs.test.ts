import { afterEach, beforeEach, expect, test } from "bun:test";
import { connect, defineType, type Client, type ObjectPatch } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";
import { startRelay } from "./relay.ts";

let hub: TestHub;
let plugin: Client;
let browser: Client;
/** What the plugin has been asked for, in the order it arrived. */
let asked: unknown[];

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("hue");
  browser = await hub.connect("browser-1");
  asked = [];
});

afterEach(async () => {
  await hub.stop();
});

async function until(condition: () => boolean): Promise<void> {
  while (!condition()) await Bun.sleep(1);
}

/** A lamp that only writes down what it is asked for. */
function announceLamp() {
  return plugin.announce("lamp-3", {
    type: ["lamp@1"],
    outputs: { on: { value: false } },
    onInput: { on: (value: unknown) => void asked.push(value) },
  });
}

test("a client sets an input, the owner gets the value, and everybody sees what was asked for", async () => {
  announceLamp();
  await settle(plugin);
  const other = await hub.connect("browser-2");
  const seen = other.subscribe("hue/lamp-3");
  await seen.ready;
  expect(seen.data?.inputs).toEqual({ on: {} });

  await browser.patch("hue/lamp-3", { inputs: { on: { value: true } } });
  await settle(plugin, other);
  expect(asked).toEqual([true]);
  expect(seen.data?.inputs).toEqual({ on: { value: true, ts: expect.any(Number) } });
  // Only the lamp itself says whether it is on.
  expect(seen.data?.outputs.on?.value).toBe(false);
});

test("the owner is told who asks, and nobody can pretend to be somebody else", async () => {
  const owner = await connectRawClient(hub.url, "sonos");
  owner.send({ op: "set", request: 1, address: "sonos/kitchen", data: { type: ["speaker@1"], inputs: { volume: {} } } });
  await owner.next();
  const phone = await connectRawClient(hub.url, "phone");
  phone.send({ op: "patch", request: 1, address: "sonos/kitchen", data: { inputs: { volume: { value: 5, ts: 1 } } }, from: "somebody" });
  expect(await phone.next()).toEqual({ op: "reply", request: 1, data: null });
  expect(await owner.next()).toEqual({ op: "patch", address: "sonos/kitchen", data: { inputs: { volume: { value: 5 } } }, from: "phone" });
});

test("F1 sets the timestamp, whatever the clock of the client says", async () => {
  announceLamp();
  await settle(plugin);
  const client = await connectRawClient(hub.url, "phone");
  const before = Date.now();
  client.send({ op: "patch", request: 1, address: "hue/lamp-3", data: { inputs: { on: { value: true, ts: 1700000000000 } } } });
  await client.next();
  const { ts } = (await browser.get("hue/lamp-3:inputs.on")) as { ts: number };
  expect(ts).toBeGreaterThanOrEqual(before);
});

test("an unknown object, an owner that is gone and an input that is not there are refused, in that order", async () => {
  const on = { inputs: { on: { value: true } } };
  await expectError(browser.patch("hue/lamp-3", on), "not-found");
  announceLamp();
  await settle(plugin);
  const power = { inputs: { power: { value: 5 } } };
  expect(await expectError(browser.patch("hue/lamp-3", power), "not-found")).toContain('"power"');

  plugin.close();
  while ((await browser.get("client/hue:outputs.connections.value")) !== 0) await Bun.sleep(1);
  // It is not marked offline yet, but nobody is there to carry anything out.
  expect(await browser.get("hue/lamp-3:online")).toBe(true);
  expect(await expectError(browser.patch("hue/lamp-3", on), "offline")).toContain("hue");
  await expectError(browser.patch("hue/lamp-3", power), "offline");
  expect(await browser.get("hue/lamp-3:inputs")).toEqual({ on: {} });
});

test("an object of F1 itself has no inputs, and its owner is always there", async () => {
  await expectError(browser.patch("client/hue", { inputs: { administrator: { value: true } } }), "not-found");
});

test("a patch with several inputs is accepted or refused as a whole", async () => {
  plugin.announce("lamp-3", {
    type: ["lamp@1"],
    onInput: { on: (value: unknown) => void asked.push(["on", value]), level: (value: unknown) => void asked.push(["level", value]) },
  });
  await settle(plugin);
  await expectError(browser.patch("hue/lamp-3", { inputs: { on: { value: true }, power: { value: 5 } } }), "not-found");
  await expectError(browser.patch("hue/lamp-3", { inputs: { on: { value: true }, level: {} } }), "invalid");
  await settle(plugin);
  expect(asked).toEqual([]);
  expect(await browser.get("hue/lamp-3:inputs")).toEqual({ on: {}, level: {} });

  await browser.patch("hue/lamp-3", { inputs: { on: { value: true }, level: { value: 5 } } });
  await settle(plugin);
  expect(asked).toEqual([["on", true], ["level", 5]]);
});

test("only the owner can remove or add an input, and null is not a value", async () => {
  announceLamp();
  await settle(plugin);
  const refused: ObjectPatch["inputs"][] = [{ on: null }, { on: {} }, { on: { value: null } }, true as never, { on: true as never }];
  for (const inputs of refused) await expectError(browser.patch("hue/lamp-3", { inputs }), "invalid");
  await expectError(browser.patch("hue/lamp-3", { inputs: { power: { value: 5 } } }), "not-found");
  await expectError(plugin.patch("hue/lamp-3", { inputs: { on: { value: null } } }), "invalid");
  expect(await browser.get("hue/lamp-3:inputs")).toEqual({ on: {} });
});

test("only the owner can change outputs, also in a patch that sets an input too", async () => {
  announceLamp();
  await settle(plugin);
  await expectError(browser.patch("hue/lamp-3", { inputs: { on: { value: true } }, outputs: { on: { value: true } } }), "not-allowed");
  await expectError(browser.patch("hue/lamp-3", { outputs: { on: { value: true } } }), "not-allowed");
  await settle(plugin);
  expect(asked).toEqual([]);
  expect(await browser.get("hue/lamp-3:outputs.on.value")).toBe(false);
});

test("the same value is passed on each time somebody asks for it", async () => {
  const lamp = announceLamp();
  await settle(plugin);
  await browser.patch("hue/lamp-3", { inputs: { on: { value: true } } });
  lamp.patch({ outputs: { on: { value: true } } });
  // Somebody turns it off at the wall.
  lamp.patch({ outputs: { on: { value: false } } });
  await browser.patch("hue/lamp-3", { inputs: { on: { value: true } } });
  await settle(plugin);
  expect(asked).toEqual([true, true]);
});

test("a request with a part of a value gives the owner the whole of it", async () => {
  plugin.announce("lamp-3", { type: ["lamp@1"], onInput: { color: (value: unknown) => void asked.push(value) } });
  await settle(plugin);
  await browser.patch("hue/lamp-3", { inputs: { color: { value: { red: 1, green: 2 } } } });
  await browser.patch("hue/lamp-3", { inputs: { color: { value: { green: 3 } } } });
  await settle(plugin);
  expect(asked).toEqual([{ red: 1, green: 2 }, { red: 1, green: 3 }]);
});

test("the owner corrects an input, and is not asked to carry out what it has written itself", async () => {
  const thermostat = plugin.announce("thermostat", {
    type: ["thermostat@1"],
    onInput: {
      target(value: number) {
        asked.push(value);
        if (value > 30) thermostat.patch({ inputs: { target: { value: 30 } } });
      },
    },
  });
  await settle(plugin);
  await browser.patch("hue/thermostat", { inputs: { target: { value: 90 } } });
  await settle(plugin, browser);
  expect(await browser.get("hue/thermostat:inputs.target.value")).toBe(30);
  await plugin.patch("hue/thermostat", { inputs: { target: { value: 20 } } });
  await settle(plugin);
  expect(asked).toEqual([90]);
});

test("the owner removes an input that cannot be used right now, and returns it", async () => {
  const lamp = announceLamp();
  await settle(plugin);
  lamp.patch({ inputs: { on: null } });
  await settle(plugin);
  expect(await browser.get("hue/lamp-3:inputs")).toEqual({});
  await expectError(browser.patch("hue/lamp-3", { inputs: { on: { value: true } } }), "not-found");
  lamp.patch({ inputs: { on: {} } });
  await settle(plugin);
  await browser.patch("hue/lamp-3", { inputs: { on: { value: true } } });
  await settle(plugin);
  expect(asked).toEqual([true]);
});

test("an input can be missing or have a value from the start", async () => {
  plugin.announce("lamp-3", {
    type: ["lamp@1"],
    onInput: { on: () => {}, level: () => {}, speed: () => {} },
    inputs: { on: null, level: { value: 5 } },
  });
  await settle(plugin);
  expect(await browser.get("hue/lamp-3:inputs")).toEqual({ level: { value: 5, ts: expect.any(Number) }, speed: {} });
});

test("an input without a function is a mistake that the author is told about", () => {
  expect(() => plugin.announce("lamp-3", { type: ["lamp@1"], inputs: { on: {} } })).toThrow(/"on".*onInput/);
  const lamp = announceLamp();
  expect(() => lamp.patch({ inputs: { level: {} } })).toThrow(/"level".*onInput/);
});

test("a request for an input that has just been removed is ignored", async () => {
  const relay = await startRelay(hub.url);
  const sonos = await connect({ url: relay.url, name: "sonos" });
  const speaker = sonos.announce("kitchen", { type: ["speaker@1"], onInput: { volume: (value: unknown) => void asked.push(value) } });
  await settle(sonos);
  speaker.patch({ inputs: { volume: null } });
  // It was on its way when the input was removed.
  relay.sendToClients({ op: "patch", address: "sonos/kitchen", data: { inputs: { volume: { value: 5 }, unknown: { value: 5 } } }, from: "browser-1" });
  await settle(sonos);
  expect(asked).toEqual([]);
  sonos.close();
  await relay.stop();
});

test("inputs keep their value when the object is announced again, and nobody is asked again", async () => {
  announceLamp();
  await settle(plugin);
  await browser.patch("hue/lamp-3", { inputs: { on: { value: true } } });
  await settle(plugin);
  const input = await browser.get("hue/lamp-3:inputs.on");
  announceLamp();
  await settle(plugin);
  expect(await browser.get("hue/lamp-3:inputs.on")).toEqual(input);

  // It is told that the new one takes over.
  plugin.onError(() => {});
  const restarted = await hub.connect("hue");
  restarted.announce("lamp-3", { type: ["lamp@1"], onInput: { on: (value: unknown) => void asked.push(value) } });
  await settle(restarted, browser);
  expect(await browser.get("hue/lamp-3:inputs.on")).toEqual(input);
  expect(asked).toEqual([true]);

  // An input that is no longer there takes its value with it.
  restarted.announce("lamp-3", { type: ["lamp@1"] });
  await settle(restarted);
  expect(await browser.get("hue/lamp-3")).not.toHaveProperty("inputs");
});

test("after a lost connection, the inputs are as the owner left them, with the values that were last asked for", async () => {
  const relay = await startRelay(hub.url);
  const sonos = await connect({ url: relay.url, name: "sonos" });
  const speaker = sonos.announce("kitchen", {
    type: ["speaker@1"],
    onInput: { volume: (value: unknown) => void asked.push(value), mute: () => {}, bass: () => {} },
  });
  speaker.patch({ inputs: { volume: { value: 3 }, mute: null } });
  await settle(sonos);
  await browser.patch("sonos/kitchen", { inputs: { volume: { value: 5 } } });
  await settle(sonos);
  relay.holdBack();
  await until(() => sonos.connection === "connecting");
  speaker.patch({ inputs: { bass: null } });
  relay.leadTo(hub.url);
  await until(() => sonos.connection === "connected");
  await settle(sonos);
  expect(await browser.get("sonos/kitchen:inputs")).toEqual({ volume: { value: 5, ts: expect.any(Number) } });
  expect(asked).toEqual([5]);
  sonos.close();
  await relay.stop();
});

test("a type describes inputs, and one that was saved without them gets them", async () => {
  const on = { portType: "state", valueType: "boolean@1" } as const;
  const older = await hub.connect("older");
  older.announce("plug", { type: [defineType({ name: "plug@1", outputs: { on } })] });
  await settle(older);
  plugin.announce("plug", { type: [defineType({ name: "plug@1", inputs: { on }, outputs: { on } })], onInput: { on: () => {} } });
  await settle(plugin);
  expect(await browser.get("type/plug@1:definition")).toEqual({ inputs: { on }, outputs: { on } });
  // The older one comes back, and the inputs stay.
  older.announce("plug", { type: [defineType({ name: "plug@1", description: "Older", outputs: { on } })] });
  await settle(older);
  expect(await browser.get("type/plug@1:definition")).toEqual({ inputs: { on }, outputs: { on } });
});

test("two different descriptions of an input are refused, on a type and on an object", async () => {
  const errors: string[] = [];
  plugin.onError(({ code, message }, { address }) => errors.push(`${code} ${address} ${message.includes('input "on"')}`));
  const boolean = { portType: "state", valueType: "boolean@1" } as const;
  const number = { portType: "state", valueType: "number@1" } as const;
  const other = await hub.connect("other");
  other.announce("plug", { type: [defineType({ name: "plug@1", inputs: { on: boolean } })] });
  await settle(other);
  plugin.announce("plug", { type: [defineType({ name: "plug@1", inputs: { on: number } })] });
  plugin.announce("lamp", { type: ["plug@1"], definition: { inputs: { on: number } } });
  // An input and an output with the same name are two ports.
  plugin.announce("dial", { type: ["plug@1"], definition: { outputs: { on: number } } });
  await settle(plugin);
  expect(errors).toEqual(["conflict type/plug@1 true", "conflict hue/lamp true"]);
  expect(await browser.get("hue/dial:definition")).toEqual({ outputs: { on: number } });
});

test("while a value is being carried out, the next one waits, and those that have been overtaken are skipped", async () => {
  const finish: (() => void)[] = [];
  const slowly = (value: unknown) => {
    asked.push(value);
    return new Promise<void>((resolve) => finish.push(resolve));
  };
  plugin.announce("lamp-3", { type: ["lamp@1"], onInput: { level: slowly, on: (value: unknown) => void asked.push(value) } });
  await settle(plugin);
  for (const value of [1, 2, 3, 4]) await browser.patch("hue/lamp-3", { inputs: { level: { value } } });
  // Other inputs do not wait.
  await browser.patch("hue/lamp-3", { inputs: { on: { value: true } } });
  await settle(plugin);
  expect(asked).toEqual([1, true]);
  finish.shift()!();
  await settle(plugin);
  expect(asked).toEqual([1, true, 4]);
  finish.shift()!();
  await settle(plugin);
  expect(asked).toEqual([1, true, 4]);
  expect(finish).toEqual([]);
});

test("a value that waits is given up when its input is removed", async () => {
  const first = Promise.withResolvers<void>();
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"], onInput: { level: (value: unknown) => (asked.push(value), first.promise) } });
  await settle(plugin);
  for (const value of [1, 2]) await browser.patch("hue/lamp-3", { inputs: { level: { value } } });
  await settle(plugin);
  lamp.patch({ inputs: { level: null } });
  first.resolve();
  await settle(plugin);
  expect(asked).toEqual([1]);
});
