import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, secretOf, startWaiting } from "./approving.ts";
import { expectError, settle } from "./helpers.ts";

// What an administrator calls a client, so that a person knows which tablet or phone it is.
let hub: TestHub;
let administrator: Client;

beforeEach(async () => {
  hub = await startTestHub({ approveAll: false, plugins: ["hue"], pluginSecret: "made-up plugin" });
  administrator = await connectAdministrator(hub, "browser-1");
});
afterEach(() => hub.stop());

const nameOf = async (client: string) => ((await administrator.get(`client/${client}`)) as LiveObject).name;
const rename = (client: string, name: string) => administrator.call(`client/${client}:calls.rename`, { name });

test("a client gets its name when it is approved, and keeps it when it connects again", async () => {
  const { connected } = await startWaiting(hub, "browser-2");
  await administrator.call("client/browser-2:calls.approve", { name: " Kitchen tablet " });
  const tablet = await connected;
  expect(await nameOf("browser-2")).toBe("Kitchen tablet");
  tablet.close();
  await (await hub.connect("browser-2", { secret: secretOf("browser-2"), description: "SM-X200, Chrome" })).get("client/browser-2");
  expect(await administrator.get("client/browser-2")).toMatchObject({ name: "Kitchen tablet", description: "SM-X200, Chrome" });
});

test("a client is renamed at any time, and an empty name takes the name away", async () => {
  expect(await nameOf("browser-1")).toBeUndefined();
  await rename("browser-1", "The computer in the office");
  await settle(administrator);
  expect(await nameOf("browser-1")).toBe("The computer in the office");
  await rename("browser-1", "  ");
  await settle(administrator);
  expect(await nameOf("browser-1")).toBeUndefined();
});

test("only an administrator renames a client, a plugin has the name that it gives itself, and a name is not too long", async () => {
  const { connected } = await startWaiting(hub, "browser-2");
  await expectError(rename("browser-2", "Too early"), "conflict");
  await administrator.call("client/browser-2:calls.approve");
  await expectError((await connected).call("client/browser-2:calls.rename", { name: "Mine" }), "not-allowed");
  (await hub.connect("hue", { secret: "made-up plugin" })).close();
  await expectError(rename("hue", "Lamps"), "conflict");
  await expectError(rename("browser-2", "x".repeat(61)), "invalid");
});
