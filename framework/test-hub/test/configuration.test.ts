import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connect, defineType, type Client } from "@f1/sdk";
import { light } from "@f1/test-hub/types";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, secretOf, startWaiting } from "./approving.ts";
import { expectError, settle, until } from "./helpers.ts";
import { startRelay } from "./relay.ts";

// The configuration of an object is changed by an administrator only, is kept for every object, and survives a restart of F1.
let hub: TestHub;
let administrator: Client;
let owner: Client;
let device: Client;
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "f1-configuration-"));
  hub = await startTestHub({ approveAll: false, file: join(folder, "saved.db") });
  administrator = await connectAdministrator(hub, "browser-1");
  owner = await connectApproved("hue");
  device = await connectApproved("kitchen");
  owner.announce("lamp-3", { type: [light] });
  await settle();
});

afterEach(async () => {
  await hub.stop();
  await rm(folder, { recursive: true, force: true });
});

/** Connects a client and lets the administrator approve it. */
async function connectApproved(name: string): Promise<Client> {
  const { connected } = await startWaiting(hub, name);
  await administrator.call(`client/${name}:calls.approve`);
  return connected;
}

test("an administrator sets the configuration of an object, and it is read back and followed", async () => {
  const following = administrator.subscribe("hue/lamp-3:config");
  await following.ready;
  await administrator.patch("hue/lamp-3", { config: { transition: 2, room: "kitchen" } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 2, room: "kitchen" });
  expect(following.data).toEqual({ transition: 2, room: "kitchen" });
  following.cancel();
});

test("a patch of the configuration changes only the fields it names, and null removes one", async () => {
  await administrator.patch("hue/lamp-3", { config: { transition: 2, room: "kitchen" } });
  await administrator.patch("hue/lamp-3", { config: { transition: 5, room: null } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 5 });
});

test("a client without the level Change cannot change the configuration. The owner can, since it may do everything with its own objects", async () => {
  await expectError(device.patch("hue/lamp-3", { config: { transition: 2 } }), "not-allowed");
  // Nothing is set and nothing is described, so the configuration is empty.
  expect(await administrator.get("hue/lamp-3:config")).toEqual({});
  await owner.patch("hue/lamp-3", { config: { transition: 3 } });
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 3 });
});

test("the configuration of an object that does not exist is refused", async () => {
  await expectError(administrator.patch("hue/nothing", { config: { transition: 2 } }), "not-found");
});

test("the configuration survives a restart of F1, also for an object that is not saved", async () => {
  await administrator.patch("hue/lamp-3", { config: { transition: 2 } });
  await settle();
  await hub.stop();
  hub = await startTestHub({ approveAll: false, file: join(folder, "saved.db") });
  // The saved approvals connect at once, so the clients that were approved before the restart are connected again directly.
  administrator = await connectAdministrator(hub, "browser-2");
  const again = await hub.connect("hue", { secret: secretOf("hue") });
  again.announce("lamp-3", { type: [light] });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 2 });
});

test("the owner describes its configuration, and the defaults are read until an administrator changes them", async () => {
  await owner.patch("hue/lamp-3", { definition: { config: { transition: { valueType: "number@1", description: "Seconds to fade", default: 1 } } } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 1 });
  await administrator.patch("hue/lamp-3", { config: { transition: 2 } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 2 });
});

test("a value that does not fit the described field is refused, and an undescribed field is accepted", async () => {
  await owner.patch("hue/lamp-3", { definition: { config: { transition: { valueType: { type: "number@1", min: 0 }, description: "Seconds to fade" } } } });
  await settle();
  await expectError(administrator.patch("hue/lamp-3", { config: { transition: "slow" } }), "invalid");
  await expectError(administrator.patch("hue/lamp-3", { config: { transition: -1 } }), "invalid");
  await administrator.patch("hue/lamp-3", { config: { anything: "goes" } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ anything: "goes" });
});

test("a configuration field needs a value type, and a default must fit it", async () => {
  // Written without a value type on purpose, which the types do not allow.
  await expectError(owner.patch("hue/lamp-3", { definition: { config: { transition: { description: "Seconds", default: 1 } } } } as never), "invalid");
  await expectError(owner.patch("hue/lamp-3", { definition: { config: { transition: { valueType: "number@1", description: "Seconds", default: "one" } } } }), "invalid");
});

test("a secret text is seen by others only as whether it is set, and is kept by the Core DB", async () => {
  await owner.patch("hue/lamp-3", { definition: { config: { token: { valueType: "string@1", description: "The access token", secret: true }, room: { valueType: "string@1", description: "The room" } } } });
  await settle();
  await administrator.patch("hue/lamp-3", { config: { token: "abc", room: "kitchen" } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ token: { set: true }, room: "kitchen" });
  expect(await administrator.get("hue/lamp-3:config.token")).toEqual({ set: true });
  await administrator.patch("hue/lamp-3", { config: { token: null } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ room: "kitchen" });
});

test("a secret text stays secret across a restart of F1", async () => {
  await owner.patch("hue/lamp-3", { definition: { config: { token: { valueType: "string@1", description: "The access token", secret: true } } } });
  await administrator.patch("hue/lamp-3", { config: { token: "abc" } });
  await settle();
  await hub.stop();
  hub = await startTestHub({ approveAll: false, file: join(folder, "saved.db") });
  administrator = await connectAdministrator(hub, "browser-3");
  const again = await hub.connect("hue", { secret: secretOf("hue") });
  again.announce("lamp-3", { type: [light] });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ token: { set: true } });
});

const heatPump = defineType({
  name: "hue.heat-pump@1",
  outputs: { power: { portType: "state", valueType: "number@1" } },
  config: {
    address: { valueType: "string@1", name: "Where it is", description: "Its address in the network" },
    interval: { valueType: { type: "number@1", min: 1, unit: "s" }, default: 10 },
    password: { valueType: "string@1", secret: true },
  },
});

test("a plugin describes configuration with a type, and the administrator reads its description and its defaults", async () => {
  owner.announce("pump", { type: [heatPump] });
  await settle(owner, administrator, owner);
  expect(await administrator.get("hue/pump:config")).toEqual({ interval: 10 });
  expect((await administrator.describe("hue/pump")).config).toEqual({
    address: { valueType: "string@1", name: "Where it is", description: "Its address in the network" },
    interval: { valueType: { type: "number@1", min: 1, unit: "s" }, default: 10 },
    password: { valueType: "string@1", secret: true },
  });
});

test("the owner is told its configuration at first and after each change, with the defaults and the secret texts", async () => {
  const told: unknown[] = [];
  const pump = owner.announce("pump", { type: [heatPump], onConfig: (config) => void told.push(config) });
  await settle(owner, administrator, owner);
  expect(told).toEqual([{ interval: 10 }]);
  await administrator.patch("hue/pump", { config: { address: "10.0.0.5", password: "abc", interval: 5 } });
  await settle(owner, administrator, owner);
  expect(told[1]).toEqual({ address: "10.0.0.5", password: "abc", interval: 5 });
  await administrator.patch("hue/pump", { config: { address: null, interval: null } });
  await settle(owner, administrator, owner);
  expect(told[2]).toEqual({ password: "abc", interval: 10 });
  expect(pump.config).toEqual({ password: "abc", interval: 10 });
  expect(told).toHaveLength(3);
  // Everybody else still sees only that it is set.
  expect(await administrator.get("hue/pump:config")).toEqual({ password: { set: true }, interval: 10 });
});

test("the owner is told what was chosen earlier, and only once when the contact was lost without a change", async () => {
  owner.announce("pump", { type: [heatPump] });
  await settle(owner, administrator, owner);
  await administrator.patch("hue/pump", { config: { password: "abc" } });
  await settle(owner, administrator, owner);
  await hub.stop();
  hub = await startTestHub({ approveAll: false, file: join(folder, "saved.db") });
  administrator = await connectAdministrator(hub, "browser-2");
  const told: unknown[] = [];
  const relay = await startRelay(hub.url);
  const again = await connect({ url: relay.url, name: "hue", secret: secretOf("hue") });
  again.announce("pump", { type: [heatPump], onConfig: (config) => void told.push(config) });
  await until(() => told.length === 1);
  expect(told).toEqual([{ password: "abc", interval: 10 }]);

  relay.disconnect();
  await until(() => again.connection !== "connected");
  await until(() => again.connection === "connected");
  await settle(owner, administrator, owner);
  expect(told).toHaveLength(1);

  relay.disconnect();
  await until(() => again.connection !== "connected");
  await administrator.patch("hue/pump", { config: { interval: 20 } });
  await until(() => told.length === 2);
  expect(told[1]).toEqual({ password: "abc", interval: 20 });
  again.close();
  await relay.stop();
});

test("what the owner says is wrong with its configuration is in its errors until a later one is right", async () => {
  owner.announce("pump", {
    type: [heatPump],
    async onConfig({ address }) {
      if (address === "10.0.0.5") throw new Error("no answer from 10.0.0.5");
    },
  });
  await administrator.patch("hue/pump", { config: { address: "10.0.0.5" } });
  await settle(owner, administrator, owner);
  expect(await administrator.get("hue/pump:outputs.error.value")).toEqual(["Configuration: no answer from 10.0.0.5"]);
  await administrator.patch("hue/pump", { config: { address: "10.0.0.6" } });
  await settle(owner, administrator, owner);
  expect(await administrator.get("hue/pump:outputs.error.value")).toEqual([]);
});

test("the owner is told again when it has described its configuration in another way", async () => {
  const told: unknown[] = [];
  const pump = owner.announce("pump", { type: [light], onConfig: (config) => void told.push(config) });
  await settle(owner, administrator, owner);
  expect(told).toEqual([]);
  pump.patch({ definition: { config: { interval: { valueType: "number@1", default: 3 } } } });
  await settle(owner, administrator, owner);
  expect(told).toEqual([{ interval: 3 }]);
});

test("a text that somebody has already set is hidden from the moment its field is described as secret", async () => {
  const following = administrator.subscribe("hue/lamp-3:config");
  await administrator.patch("hue/lamp-3", { config: { token: "abc", room: "hall" } });
  await owner.patch("hue/lamp-3", { definition: { config: { token: { valueType: "string@1", secret: true } } } });
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ token: { set: true }, room: "hall" });
  await settle(administrator);
  expect(following.data).toEqual({ token: { set: true }, room: "hall" });
  // The same when it is a type that describes it, also one that comes after the object.
  owner.announce("valve", { type: ["hue.valve@1"] });
  await settle(owner);
  await administrator.patch("hue/valve", { config: { token: "abc" } });
  owner.announce("another-valve", { type: [defineType({ name: "hue.valve@1", config: { token: { valueType: "string@1", secret: true } } })] });
  await settle(owner);
  expect(await administrator.get("hue/valve:config")).toEqual({ token: { set: true } });
  expect(JSON.stringify(await administrator.get("hue/valve"))).not.toContain("abc");
});

test("a secret text cannot have a default, since everybody can read a description", async () => {
  await expectError(owner.patch("hue/lamp-3", { definition: { config: { token: { valueType: "string@1", secret: true, default: "admin" } } } }), "invalid");
});

test("the owner is told when the last of its configuration is gone, and also when the rest of the change is refused", async () => {
  const told: unknown[] = [];
  const pump = owner.announce("pump", { type: [light], onConfig: (config) => void told.push(config) });
  await settle(owner);
  await administrator.patch("hue/pump", { config: { transition: 2 } });
  await administrator.patch("hue/pump", { config: { transition: null } });
  await settle(owner, administrator, owner);
  expect(told).toEqual([{ transition: 2 }, {}]);
  pump.patch({ definition: { config: { interval: { valueType: "number@1", default: 3 } } } });
  await settle(owner);
  pump.patch({ definition: null });
  await settle(owner, administrator, owner);
  expect(told.slice(2)).toEqual([{ interval: 3 }, {}]);
  expect(pump.config).toEqual({});

  await expectError(administrator.patch("hue/pump", { config: { transition: 4 }, userTags: "wrong" as never }), "invalid");
  await settle(owner, administrator, owner);
  expect(told[4]).toEqual({ transition: 4 });
});

test("a field is secret as soon as one of its descriptions says so, whichever comes first", async () => {
  const valve = defineType({ name: "hue.open-valve@1", config: { token: { valueType: "string@1" } } });
  owner.announce("valve", { type: [valve], definition: { config: { token: { valueType: "string@1", secret: true } } } });
  await settle(owner);
  await administrator.patch("hue/valve", { config: { token: "abc" } });
  expect(await administrator.get("hue/valve:config")).toEqual({ token: { set: true } });
  expect((await administrator.describe("hue/valve")).config.token).toEqual({ valueType: "string@1", secret: true });
});

test("somebody who follows the configuration gets the default back when a value is taken away, also the last one", async () => {
  owner.announce("pump", { type: [heatPump] });
  await settle(owner);
  const following = administrator.subscribe("hue/pump:config");
  const one = administrator.subscribe("hue/pump:config.interval");
  await Promise.all([following.ready, one.ready]);
  expect(following.data).toEqual({ interval: 10 });
  await administrator.patch("hue/pump", { config: { interval: 5, address: "10.0.0.5" } });
  await settle(administrator);
  expect(following.data).toEqual({ interval: 5, address: "10.0.0.5" });
  await administrator.patch("hue/pump", { config: { interval: null } });
  await settle(administrator);
  expect([following.data, one.data]).toEqual([{ interval: 10, address: "10.0.0.5" }, 10]);
  await administrator.patch("hue/pump", { config: { interval: 7, address: null } });
  await administrator.patch("hue/pump", { config: { interval: null } });
  await settle(administrator);
  expect([following.data, one.data]).toEqual([{ interval: 10 }, 10]);
});

test("somebody who follows the configuration gets a default that is described later", async () => {
  const following = administrator.subscribe("hue/lamp-3:config");
  await following.ready;
  await owner.patch("hue/lamp-3", { definition: { config: { transition: { valueType: "number@1", default: 1 } } } });
  await settle(administrator);
  expect(following.data).toEqual({ transition: 1 });
});

test("a value that does not fit any more is not given to the owner, and the errors say so until it is corrected", async () => {
  await administrator.patch("hue/lamp-3", { config: { transition: "slow" } });
  const told: unknown[] = [];
  owner.announce("lamp-3", { type: [light], definition: { config: { transition: { valueType: "number@1", name: "Fade" } } }, onConfig: (config) => void told.push(config) });
  await settle(owner, administrator, owner);
  expect(told).toEqual([]);
  expect((await administrator.get("hue/lamp-3:outputs.error.value")) as unknown).toEqual([expect.stringMatching(/^Configuration: Fade.*number/)]);
  await administrator.patch("hue/lamp-3", { config: { transition: 2 } });
  await settle(owner, administrator, owner);
  expect(told).toEqual([{ transition: 2 }]);
  expect(await administrator.get("hue/lamp-3:outputs.error.value")).toEqual([]);
});

test("a secret text is not in the errors, also when the owner repeats it there", async () => {
  owner.announce("pump", {
    type: [heatPump],
    onConfig({ password }) {
      if (password !== undefined) throw new Error(`the pump refused "${password}"`);
    },
  });
  await administrator.patch("hue/pump", { config: { password: "abc" } });
  await settle(owner, administrator, owner);
  expect(await administrator.get("hue/pump:outputs.error.value")).toEqual(['Configuration: the pump refused "•••"']);
});

test("a secret text is in nothing that another client can read: no object, no history and no log", async () => {
  const secretText = "a-secret-to-look-for";
  const written: string[] = [];
  const consoles = (["log", "info", "warn", "error", "debug"] as const).map((method) => spyOn(console, method).mockImplementation((...texts: unknown[]) => void written.push(texts.map(String).join(" "))));
  try {
    owner.announce("pump", { type: [heatPump], outputs: { power: { value: 5 } }, onConfig: () => {} });
    await settle(owner);
    const everything: unknown[] = [];
    const following = device.subscribe("hue/pump");
    following.onChange((data) => everything.push(structuredClone(data)));
    await administrator.patch("hue/pump", { recording: { all: true }, config: { password: secretText } });
    // Refused, and the refusal must not repeat it either.
    everything.push(await device.patch("hue/pump", { config: { password: secretText } }).catch(String));
    await settle(owner, administrator, device);
    const all = device.subscribe({ online: [true, false] });
    await all.ready;
    for (const id of Object.keys(all.data)) everything.push(await device.get(id as "hue/pump"));
    everything.push(await device.get("client/browser-1:outputs._requests").catch(String));
    expect(everything.length).toBeGreaterThan(5);
    expect(JSON.stringify([everything, written])).not.toContain(secretText);
  } finally {
    for (const spy of consoles) spy.mockRestore();
  }
});
