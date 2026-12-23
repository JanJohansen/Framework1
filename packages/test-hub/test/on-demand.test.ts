import { afterEach, beforeEach, expect, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connect, type Client } from "@f1/sdk";
import { settle } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";
import { startRelay, type Relay } from "./relay.ts";

const power = "hue/plug-1:outputs.power";

let hub: TestHub;
let relay: Relay;
let plugin: Client;
let browser: Client;

beforeEach(async () => {
  hub = await startTestHub();
  relay = await startRelay(hub.url);
  plugin = await connect({ url: relay.url, name: "hue" });
  browser = await hub.connect("browser-1");
});

afterEach(async () => {
  plugin.close();
  await relay.stop();
  await hub.stop();
});

function announcePlug() {
  return plugin.announce("plug-1", {
    type: ["plug@1"],
    outputs: { on: { value: true }, power: { onDemand: true, value: 5 } },
  });
}

test("an on-demand state is sent only while somebody subscribes to it", async () => {
  const plug = announcePlug();
  plug.patch({ outputs: { power: { value: 6 } } });
  await plugin.patch("hue/plug-1", { outputs: { power: { value: 7 } } });
  await settle(plugin);
  expect(JSON.stringify(relay.takeSent())).not.toMatch(/"value":[567]/);

  const subscription = browser.subscribe(power);
  await subscription.ready;
  expect(subscription.data).toEqual({ onDemand: true, value: 7, ts: expect.any(Number) });
  expect(hub.subscriptions(power)).toEqual({ clients: 1, ownerAsked: true });

  plug.patch({ outputs: { power: { value: 8 } } });
  await settle(plugin, browser);
  expect(subscription.data).toMatchObject({ value: 8 });

  subscription.cancel();
  await settle(browser, plugin);
  relay.takeSent();
  plug.patch({ outputs: { power: { value: 9 } } });
  await settle(plugin);
  expect(relay.takeSent()).toEqual([]);
  expect(hub.subscriptions(power)).toEqual({ clients: 0, ownerAsked: false });
});

test("a subscriber who comes later gets the latest value from the hub, and the owner is not asked again", async () => {
  const plug = announcePlug();
  await settle(plugin);
  await browser.subscribe(power).ready;
  plug.patch({ outputs: { power: { value: 8 } } });
  await settle(plugin);
  relay.takeSent();

  const tablet = await hub.connect("tablet");
  const value = tablet.subscribe("hue/plug-1:outputs.power.value");
  await value.ready;
  expect(value.data).toBe(8);
  await settle(plugin);
  expect(relay.takeSent()).toEqual([]);
});

test("a subscription to a whole object includes neither its events nor its on-demand values", async () => {
  const plug = announcePlug();
  await settle(plugin);
  const object = browser.subscribe("hue/plug-1");
  const outputs = browser.subscribe("hue/plug-1:outputs");
  const events: unknown[] = [];
  object.onEvent((event) => events.push(event));
  await Promise.all([object.ready, outputs.ready]);
  const withoutValue = { on: { value: true }, power: { onDemand: true } };
  expect(object.data).toMatchObject({ outputs: withoutValue });
  expect(object.data?.outputs.power).toEqual({ onDemand: true });
  expect(hub.subscriptions(power)).toEqual({ clients: 0, ownerAsked: false });

  // Another part of the same program wants the value and the event.
  const changes: unknown[] = [];
  object.onChange((data) => changes.push(data));
  const value = browser.subscribe(power);
  browser.subscribe("hue/plug-1:outputs.pressed");
  await value.ready;
  await settle(browser, plugin);
  plug.emit("pressed");
  plug.patch({ outputs: { power: { value: 6 } } });
  await settle(plugin, browser);
  expect(value.data).toMatchObject({ value: 6 });
  expect(object.data?.outputs.power).toEqual({ onDemand: true });
  expect(outputs.data).toMatchObject({ power: { onDemand: true } });
  expect(outputs.data).not.toMatchObject({ power: { value: 6 } });
  expect(changes).toEqual([]);
  expect(events).toEqual([]);
});

test("opening the whole object does not disturb a subscription to its on-demand value", async () => {
  const plug = announcePlug();
  await settle(plugin);
  const value = browser.subscribe(power);
  await value.ready;
  const changes: unknown[] = [];
  value.onChange((data) => changes.push(data));

  await browser.subscribe("hue/plug-1").ready;
  plug.patch({ name: "Kettle" });
  await settle(plugin, browser);
  expect(changes).toEqual([]);
  expect(value.data).toMatchObject({ value: 5 });
});

test("an on-demand state can be subscribed to before its object exists, and again after it has returned", async () => {
  const subscription = browser.subscribe(power);
  await subscription.ready;
  expect(subscription.data).toBeUndefined();

  const plug = announcePlug();
  await settle(plugin, plugin, browser);
  expect(subscription.data).toMatchObject({ value: 5 });

  plug.remove();
  await settle(plugin, browser);
  expect(subscription.data).toBeUndefined();
  expect(hub.subscriptions(power)).toEqual({ clients: 1, ownerAsked: false });

  announcePlug();
  await settle(plugin, plugin, browser);
  expect(subscription.data).toMatchObject({ value: 5 });
});

test("an older on-demand value does not replace a newer one, and the answer of the owner is the whole value", async () => {
  const owner = await connectRawClient(hub.url, "sun");
  const patch = (value: unknown, ts?: number) => ({ op: "patch", address: "sun/panel", data: { outputs: { power: { value, ts } } } });
  owner.send({ op: "set", request: 1, address: "sun/panel", data: { type: ["panel@1"], outputs: { power: { onDemand: true } } } });
  await owner.next();
  const subscription = browser.subscribe("sun/panel:outputs.power.value");
  const { request } = (await owner.next()) as { request: number };

  owner.send(patch({ early: 1 }));
  owner.send({ op: "reply", request, data: { value: { now: 2 }, ts: 2000 } });
  await subscription.ready;
  expect(subscription.data).toEqual({ now: 2 });

  owner.send([patch({ now: 1 }, 1000), { op: "get", request: 2, address: "sun/panel:outputs.power.value" }]);
  expect(await owner.next()).toEqual({ op: "reply", request: 2, data: { now: 2 } });
  await settle(browser);
  expect(subscription.data).toEqual({ now: 2 });
});

test("what is gone from an on-demand value when its owner returns is also gone for those who subscribed all the time", async () => {
  const announce = async (value?: object) => {
    const owner = await hub.connect("sun");
    owner.announce("panel", { type: ["panel@1"], outputs: { power: { onDemand: true, value } } });
    await settle(owner, owner, browser);
    return owner;
  };
  const first = await announce({ now: 1, details: { peak: 5, low: 1 }, unit: "W" });
  const power = browser.subscribe("sun/panel:outputs.power");
  const details = browser.subscribe("sun/panel:outputs.power.value.details");
  await Promise.all([power.ready, details.ready]);
  const seen: unknown[] = [];
  power.onChange((data) => seen.push(data));

  // In a new process, so the client library of the owner does not know what was sent before.
  first.close();
  const second = await announce({ now: 2, details: { peak: 5 } });
  expect(power.data).toEqual({ onDemand: true, value: { now: 2, details: { peak: 5 } }, ts: expect.any(Number) });
  expect(details.data).toEqual({ peak: 5 });
  expect(seen).toHaveLength(1);
  expect(await browser.get("sun/panel:outputs.power")).toEqual(power.data);

  second.close();
  await announce();
  expect(power.data).toEqual({ onDemand: true });
  expect(details.data).toBeUndefined();
});

test("an owner can turn a state into an on-demand state and back", async () => {
  const plug = plugin.announce("plug-1", { type: ["plug@1"], outputs: { power: { value: 5 } } });
  plug.patch({ outputs: { power: { onDemand: true } } });
  plug.patch({ outputs: { power: { value: 6 } } });
  await settle(plugin);
  expect(await browser.get(power)).toEqual({ onDemand: true });

  plug.patch({ outputs: { power: { onDemand: false } } });
  await settle(plugin);
  expect(await browser.get(power)).toEqual({ onDemand: false, value: 6, ts: expect.any(Number) });
});
