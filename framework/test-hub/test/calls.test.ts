import { afterEach, beforeEach, expect, test } from "bun:test";
import { connect, type Client, type OwnedObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";
import { startRelay } from "./relay.ts";

let hub: TestHub;
let plugin: Client;
let browser: Client;

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("hue");
  browser = await hub.connect("browser-1");
});

afterEach(async () => {
  await hub.stop();
});

const blink = "hue/lamp-3:calls.blink";

/** A lamp whose function `blink` is the given one. */
function announceLamp(onBlink: (given: Record<string, unknown>) => unknown): OwnedObject {
  return plugin.announce("lamp-3", { type: ["lamp@1"], onCall: { blink: onBlink } });
}

test("a client calls an object, and gets what the function of the owner returns", async () => {
  plugin.announce("lamp-3", {
    type: ["lamp@1"],
    onCall: { blink: async ({ times }: { times: number }) => `blinked ${times} times` },
  });
  await settle(plugin);
  expect(await browser.get("hue/lamp-3:calls")).toEqual({ blink: {} });
  expect(await browser.call("hue/lamp-3:calls.blink", { times: 3 })).toBe("blinked 3 times");
});

test("the owner is told which client makes the call, so that it can refuse some of them", async () => {
  plugin.announce("safe", {
    type: ["safe@1"],
    onCall: {
      open(_given: unknown, { from }) {
        if (from !== browser.name) throw new Error("Only the browser can open it");
        return `opened for ${from}`;
      },
    },
  });
  await settle(plugin);
  expect(await browser.call("hue/safe:calls.open")).toBe(`opened for ${browser.name}`);
  await expect(plugin.call("hue/safe:calls.open")).rejects.toThrow("Only the browser");
});

test("a call without arguments and without a result gives null", async () => {
  const given: unknown[] = [];
  announceLamp((received) => void given.push(received));
  await settle(plugin);
  expect(await browser.call(blink)).toBeNull();
  expect(given).toEqual([{}]);
});

test("the owner is told who calls, and nobody can pretend to be somebody else", async () => {
  const owner = await connectRawClient(hub.url, "sonos");
  owner.send({ op: "set", request: 1, address: "sonos/kitchen", data: { type: ["speaker@1"], calls: { play: { anything: "else" } } } });
  await owner.next();
  const phone = await connectRawClient(hub.url, "phone");
  phone.send({ op: "call", request: 5, address: "sonos/kitchen:calls.play", data: { song: "Hallelujah" }, from: "somebody" });
  const received = (await owner.next()) as { request: number };
  expect(received).toEqual({
    op: "call",
    request: expect.any(Number),
    address: "sonos/kitchen:calls.play",
    data: { song: "Hallelujah" },
    from: "phone",
  } as never);
  owner.send({ op: "reply", request: received.request, data: "playing" });
  expect(await phone.next()).toEqual({ op: "reply", request: 5, data: "playing" });
  expect(await browser.get("sonos/kitchen:calls")).toEqual({ play: {} });
});

test("only the owner can answer a call", async () => {
  const owner = await connectRawClient(hub.url, "sonos");
  owner.send({ op: "set", request: 1, address: "sonos/kitchen", data: { type: ["speaker@1"], calls: { play: {} } } });
  await owner.next();
  const result = browser.call("sonos/kitchen:calls.play");
  const { request } = (await owner.next()) as { request: number };
  const other = await connectRawClient(hub.url, "phone");
  other.send({ op: "reply", request, data: "from somebody else" });
  other.send({ op: "ping", request: 1 });
  await other.next();
  owner.send({ op: "reply", request, data: "from the owner" });
  expect(await result).toBe("from the owner");
});

test("an unknown object, an owner that is gone and a call that is not there are refused, in that order", async () => {
  await expectError(browser.call(blink), "not-found");
  announceLamp(() => {});
  await settle(plugin);
  expect(await expectError(browser.call("hue/lamp-3:calls.explode"), "not-found")).toContain('"explode"');
  await expectError(browser.call("client/hue:calls.explode"), "not-found");

  plugin.close();
  while ((await browser.get("client/hue:outputs.connections.value")) !== 0) await Bun.sleep(1);
  expect(await expectError(browser.call(blink), "offline")).toContain("hue");
  await expectError(browser.call("hue/lamp-3:calls.explode"), "offline");
});

test("an address that is not that of a call is invalid, and so are arguments without names", async () => {
  announceLamp(() => {});
  await settle(plugin);
  for (const address of ["hue/lamp-3", "hue/lamp-3:calls", "hue/lamp-3:outputs.blink", "hue/lamp-3:calls.blink.twice"]) {
    await expectError(browser.call(address), "invalid");
  }
  await expectError(browser.call(blink, [3] as never), "invalid");
});

test("the owner decides which calls there are right now", async () => {
  const lamp = announceLamp(() => "done");
  lamp.patch({ calls: { blink: null } });
  await settle(plugin);
  expect(await browser.get("hue/lamp-3:calls")).toEqual({});
  await expectError(browser.call(blink), "not-found");
  lamp.patch({ calls: { blink: {} } });
  await settle(plugin);
  expect(await browser.call(blink)).toBe("done");

  plugin.announce("lamp-4", { type: ["lamp@1"], onCall: { blink: () => {} }, calls: { blink: null } });
  await settle(plugin);
  await expectError(browser.call("hue/lamp-4:calls.blink"), "not-found");
  await expectError(browser.patch("hue/lamp-3", { calls: { blink: null } }), "not-allowed");
  expect(() => lamp.patch({ calls: { explode: {} } })).toThrow("onCall");
});

test("when the function fails, the caller gets failed with its text", async () => {
  announceLamp(async () => {
    throw new Error("The lamp is broken");
  });
  await settle(plugin);
  expect(await expectError(browser.call(blink), "failed")).toBe("The lamp is broken");
});

test("an error from something else that the function uses is still failed, because something may have happened", async () => {
  announceLamp(() => plugin.call("nobody/nothing:calls.help"));
  await settle(plugin);
  expect(await expectError(browser.call(blink), "failed")).toContain("nobody/nothing");
});

test("a result that cannot be sent is failed", async () => {
  announceLamp(() => 5n);
  await settle(plugin);
  await expectError(browser.call(blink), "failed");
});

test("calls do not wait for each other, none is skipped, and messages from others are not delayed", async () => {
  const release = new Map<unknown, () => void>();
  announceLamp(({ times }) => new Promise((resolve) => release.set(times, () => resolve(times))));
  await settle(plugin);
  const results = [1, 2, 3].map((times) => browser.call(blink, { times }));
  while (release.size < 3) await Bun.sleep(1);
  // The hub waits for three answers, and still answers this.
  expect(await browser.get("hue/lamp-3:type")).toEqual(["lamp@1"]);
  release.get(3)!();
  expect(await results[2]).toBe(3);
  release.get(1)!();
  release.get(2)!();
  expect(await Promise.all(results)).toEqual([1, 2, 3]);
});

test("an owner that disappears during a call gives result-unknown, and is not asked again when it returns", async () => {
  let count = 0;
  const tooLate = Promise.withResolvers<string>();
  const relay = await startRelay(hub.url);
  const owner = await connect({ url: relay.url, name: "sonos" });
  owner.announce("kitchen", {
    type: ["speaker@1"],
    onCall: {
      play: () => {
        count++;
        return count === 1 ? tooLate.promise : "played";
      },
    },
  });
  await settle(owner);
  const result = browser.call("sonos/kitchen:calls.play");
  while (count === 0) await Bun.sleep(1);
  relay.disconnect();
  expect(await expectError(result, "result-unknown")).toContain("sonos");
  while (owner.connection !== "connected") await Bun.sleep(1);
  await settle(owner);
  relay.takeSent();
  tooLate.resolve("too late");
  await Bun.sleep(1);
  // The answer to the first call belongs to a connection that is gone.
  expect(relay.takeSent()).toEqual([]);
  expect(count).toBe(1);
  expect(await browser.call("sonos/kitchen:calls.play")).toBe("played");
  owner.close();
  await relay.stop();
});

test("a caller that loses its own connection during a call gets result-unknown, and offline before one is sent", async () => {
  let wasCalled = false;
  announceLamp(() => {
    wasCalled = true;
    return new Promise(() => {});
  });
  await settle(plugin);
  const relay = await startRelay(hub.url);
  const caller = await connect({ url: relay.url, name: "phone" });
  const result = caller.call(blink);
  while (!wasCalled) await Bun.sleep(1);
  relay.refuse();
  await expectError(result, "result-unknown");
  await expectError(caller.call(blink), "offline");
  caller.close();
  await relay.stop();
});

test("the caller can set a time limit, which the owner is told, and an answer that comes later is ignored", async () => {
  const given: unknown[] = [];
  const tooLate = Promise.withResolvers<string>();
  announceLamp((received) => {
    given.push(received);
    return tooLate.promise;
  });
  await settle(plugin);
  await expectError(browser.call(blink, { times: 3, f1Timeout: 10 }), "timeout");
  expect(given).toEqual([{ times: 3, f1Timeout: 10 }]);
  tooLate.resolve("too late");
  await settle(plugin, browser);
  expect(await browser.call(blink, { f1Timeout: 600_000 })).toBe("too late");
  for (const f1Timeout of [0, -1, "5000" as never]) await expectError(browser.call(blink, { f1Timeout }), "invalid");
});

test("a scope that is closed can still call, and an object keeps its calls when it is announced again", async () => {
  announceLamp(() => "first");
  announceLamp(() => "second");
  await settle(plugin);
  const scope = browser.scope();
  scope.close();
  expect(await scope.call(blink)).toBe("second");
});
