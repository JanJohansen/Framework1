import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { connect, type Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, outputsOf, secretOf } from "./approving.ts";
import { expectError, settle, until } from "./helpers.ts";
import { openRawClient } from "./raw-client.ts";

// An administrator refuses a client that waits, so that it cannot go on asking.
let hub: TestHub;
let administrator: Client;

beforeEach(async () => {
  hub = await startTestHub({ approveAll: false });
  administrator = await connectAdministrator(hub, "browser-1");
});

afterEach(async () => {
  await hub.stop();
});

const setRefused = (value: boolean, by = administrator) => by.call("client/stranger:calls.setRefused", { value });
const hello = { op: "hello", protocol: [1], name: "stranger", secret: secretOf("stranger"), code: "482 913" };
async function openStranger(url = hub.url) {
  const stranger = await openRawClient(url);
  stranger.send(hello);
  return stranger;
}

test("a client that is refused is told so at once, and can do nothing", async () => {
  const stranger = await openStranger();
  expect(await stranger.next()).toEqual({ op: "waiting" });
  expect(await setRefused(true)).toBeNull();
  expect(await stranger.next()).toEqual({ op: "waiting", refused: true });
  stranger.send({ op: "get", request: 1, address: "type/client@1" });
  expect(await stranger.next()).toMatchObject({ request: 1, error: { code: "not-allowed", message: expect.stringContaining("refused") } });
  expect(await outputsOf(administrator, "client/stranger")).toEqual({ waiting: true, refused: true, administrator: false, disabled: false, connections: 1, type: "device", error: [] });
  await expectError(administrator.call("client/stranger:calls.approve"), "conflict");
});

test("it stays refused when it tries again, and with another secret", async () => {
  const stranger = await openStranger();
  await stranger.next();
  await setRefused(true);
  stranger.close();
  await until(async () => (await outputsOf(administrator, "client/stranger")).connections === 0);

  const again = await openRawClient(hub.url);
  again.send({ ...hello, secret: "another secret" });
  expect(await again.next()).toEqual({ op: "waiting", refused: true });
  expect(await outputsOf(administrator, "client/stranger")).not.toHaveProperty("code");
});

test("it stays refused when F1 is started again", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-refused-`);
  const start = () => startTestHub({ approveAll: false, file: `${folder}/framework1.sqlite` });
  let saved = await start();
  try {
    const owner = await connectAdministrator(saved, "browser-1");
    const stranger = await openStranger(saved.url);
    await stranger.next();
    await setRefused(true, owner);
    await settle(owner);
    await saved.stop();
    saved = await start();
    expect(await (await openStranger(saved.url)).next()).toEqual({ op: "waiting", refused: true });
    // One that may ask again is not saved any more.
    const back = await saved.connect("browser-1", { secret: secretOf("browser-1") });
    await setRefused(false, back);
    await settle(back);
    await saved.stop();
    saved = await start();
    const last = await saved.connect("browser-1", { secret: secretOf("browser-1") });
    expect(Object.keys(await last.get({ type: "client@1" }))).toEqual(["client/browser-1"]);
  } finally {
    await saved.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
});

test("an administrator lets it ask again, and it then waits as before", async () => {
  const waits: boolean[] = [];
  const connected = connect({ url: hub.url, name: "stranger", secret: secretOf("stranger"), onWaiting: (_code, _enter, _isDisabled, isRefused) => void waits.push(isRefused) });
  await until(() => waits.length === 1);
  await setRefused(true);
  await until(() => waits.length === 2);
  await setRefused(false);
  await until(() => waits.length === 3);
  expect(waits).toEqual([false, true, false]);
  expect(await outputsOf(administrator, "client/stranger")).toMatchObject({ waiting: true, code: expect.any(String) });
  expect(await outputsOf(administrator, "client/stranger")).not.toHaveProperty("refused");
  await administrator.call("client/stranger:calls.approve");
  (await connected).close();
});

test("one that is not connected is forgotten when it may ask again", async () => {
  const stranger = await openStranger();
  await stranger.next();
  await setRefused(true);
  stranger.close();
  await until(async () => (await outputsOf(administrator, "client/stranger")).connections === 0);
  await setRefused(false);
  await expectError(administrator.get("client/stranger"), "not-found");
});

test("an administrator code lets it in, since nobody may be locked out of F1", async () => {
  const stranger = await openStranger();
  await stranger.next();
  await setRefused(true);
  await stranger.next();
  stranger.send({ ...hello, adminCode: await hub.createAdministratorCode() });
  expect(await stranger.next()).toMatchObject({ op: "welcome" });
  expect(await outputsOf(administrator, "client/stranger")).toEqual({ waiting: false, role: "role/administrator", administrator: true, disabled: false, connections: 1, type: "device", error: [] });
});

test("only one that waits can be refused, and only an administrator does it", async () => {
  await expectError(administrator.call("client/browser-1:calls.setRefused", { value: true }), "conflict");
  await expectError(administrator.call("client/browser-1:calls.setRefused", { value: false }), "conflict");
  const stranger = await openStranger();
  await stranger.next();
  await administrator.call("client/stranger:calls.approve");
  await expectError(setRefused(true), "conflict");
  const kitchen = hub.connect("kitchen", { secret: secretOf("kitchen"), onWaiting: () => void administrator.call("client/kitchen:calls.approve") });
  await expectError(setRefused(true, await kitchen), "not-allowed");
});
