import { afterEach, beforeEach, expect, setSystemTime, spyOn, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { Client, EnterAdministratorCode } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle } from "./helpers.ts";
import { openRawClient } from "./raw-client.ts";

let hub: TestHub;

beforeEach(async () => {
  hub = await startTestHub({ approveAll: false });
});

afterEach(async () => {
  setSystemTime();
  await hub.stop();
});

const notAllowed = { code: "not-allowed", message: expect.any(String) };

/** What a client says first. The secret follows from the name, unless the test needs another one. */
function hello(name: string, others: object = {}) {
  return { op: "hello", protocol: [1], name, secret: secretOf(name), code: "482 913", ...others };
}

function secretOf(name: string): string {
  return `secret of ${name}`;
}

interface WaitingClient {
  code: string;
  enterAdministratorCode: EnterAdministratorCode;
  /** Finished when the client has been approved. */
  connected: Promise<Client>;
}

/** Connects a new client with the SDK, and is finished when it waits for approval. */
function startWaiting(name: string, on = hub): Promise<WaitingClient> {
  return new Promise((resolve, reject) => {
    const connected = on.connect(name, {
      secret: secretOf(name),
      onWaiting: (code, enterAdministratorCode) => resolve({ code, enterAdministratorCode, connected }),
    });
    connected.catch(reject);
  });
}

async function connectApproved(name: string, on = hub): Promise<Client> {
  const { enterAdministratorCode, connected } = await startWaiting(name, on);
  await enterAdministratorCode(await on.createAdministratorCode());
  return connected;
}

/** The values of the outputs, without timestamps. */
async function outputsOf(client: Client, id: string) {
  const { outputs } = await client.get(id as `client/${string}`) as { outputs: Record<string, { value?: unknown }> };
  return Object.fromEntries(Object.entries(outputs).map(([name, { value }]) => [name, value]));
}

test("a new client waits, and can do nothing else until it is approved", async () => {
  const client = await openRawClient(hub.url);
  client.send(hello("browser-1"));
  expect(await client.next()).toEqual({ op: "waiting" });

  client.send({ op: "get", request: 1, address: "type/client@1" });
  expect(await client.next()).toEqual({ op: "reply", request: 1, error: notAllowed });
  client.send({ op: "set", address: "browser-1/panel", data: { type: ["panel@1"] } });
  expect(await client.next()).toEqual({ op: "error", about: "set", address: "browser-1/panel", error: notAllowed });

  client.send(hello("browser-1", { adminCode: await hub.createAdministratorCode() }));
  expect(await client.next()).toMatchObject({ op: "welcome", protocol: 1 });
  client.send({ op: "get", request: 2, address: "browser-1/panel" });
  expect(await client.next()).toMatchObject({ request: 2, error: { code: "not-found" } });
});

test("connect is finished when the client is approved, and shows a code until then", async () => {
  const { code, enterAdministratorCode, connected } = await startWaiting("browser-1");
  expect(code).toMatch(/^\d{3} \d{3}$/);
  await enterAdministratorCode(await hub.createAdministratorCode());
  const browser = await connected;
  expect(await outputsOf(browser, "client/browser-1")).toEqual({ waiting: false, administrator: true, connections: 1, error: [] });
});

test("a program that does not handle waiting writes its code to the console", async () => {
  const log = spyOn(console, "log").mockImplementation(() => {});
  try {
    const connected = hub.connect("sensor", { secret: secretOf("sensor") });
    connected.catch(() => {});
    while (log.mock.calls.length === 0) await Bun.sleep(1);
    expect(log.mock.calls[0]![0]).toMatch(/\d{3} \d{3}/);
  } finally {
    log.mockRestore();
  }
});

test("an administrator code works once", async () => {
  const code = await hub.createAdministratorCode();
  const first = await startWaiting("browser-1");
  const second = await startWaiting("browser-2");
  await first.enterAdministratorCode(code);
  await expectError(second.enterAdministratorCode(code), "not-allowed");
  // The client still waits, and can try a new one.
  await second.enterAdministratorCode(await hub.createAdministratorCode());
  await second.connected;
});

test("an administrator code may be written with small letters and without the hyphen", async () => {
  const { enterAdministratorCode, connected } = await startWaiting("browser-1");
  const code = await hub.createAdministratorCode();
  expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  await enterAdministratorCode(` ${code.toLowerCase().replace("-", "")} `);
  await connected;
});

test("an administrator code expires after 10 minutes", async () => {
  const { enterAdministratorCode, connected } = await startWaiting("browser-1");
  const minutes = 60_000;
  const tooOld = await hub.createAdministratorCode();
  // Not before the code is made, which can take a millisecond. The code would then still be valid.
  const start = Date.now();
  setSystemTime(start + 10 * minutes);
  await expectError(enterAdministratorCode(tooOld), "not-allowed");

  const inTime = await hub.createAdministratorCode();
  setSystemTime(start + 20 * minutes - 1000);
  await enterAdministratorCode(inTime);
  await connected;
});

test("an administrator code cannot be found by trying, also not from many connections", async () => {
  const right = await hub.createAdministratorCode();
  for (let attempt = 0; attempt < 10; attempt++) {
    const { enterAdministratorCode } = await startWaiting(`guess-${attempt}`);
    await expectError(enterAdministratorCode("0000-0000"), "not-allowed");
  }
  const { enterAdministratorCode } = await startWaiting("browser-1");
  await expectError(enterAdministratorCode(right), "not-allowed");
});

test("a new administrator code replaces the one before", async () => {
  const { enterAdministratorCode, connected } = await startWaiting("browser-1");
  const old = await hub.createAdministratorCode();
  const current = await hub.createAdministratorCode();
  await expectError(enterAdministratorCode(old), "not-allowed");
  await enterAdministratorCode(current);
  await connected;
});

test("a name works only with the secret it was approved with", async () => {
  await connectApproved("browser-1");
  await expectError(hub.connect("browser-1", { secret: "another secret" }), "not-allowed");
  // The right one needs no approval again.
  await hub.connect("browser-1", { secret: secretOf("browser-1") });
});

test("a second new client cannot ask for a name that another one waits for", async () => {
  await startWaiting("browser-1");
  const second = await openRawClient(hub.url);
  second.send(hello("browser-1", { secret: "another secret" }));
  expect(await second.next()).toEqual({ op: "error", about: "hello", error: notAllowed });
  expect(await second.next()).toEqual({ op: "close", reason: "name-taken" });
  await second.closed;
});

test("a client without a secret is refused", async () => {
  await expectError(hub.connect("browser-1"), "invalid");
});

test("two tabs of a waiting browser are approved together", async () => {
  const first = await startWaiting("browser-1");
  const second = await startWaiting("browser-1");
  await first.enterAdministratorCode(await hub.createAdministratorCode());
  await first.connected;
  await second.connected;
});

test("each client is an object owned by F1, which shows whether it waits and how many connections it has", async () => {
  const browser = await connectApproved("browser-1");
  const waiting = await openRawClient(hub.url);
  waiting.send(hello("kitchen", { description: "The tablet in the kitchen" }));
  await waiting.next();

  expect(await browser.get("client/kitchen")).toMatchObject({ type: ["client@1"], owner: "f1", description: "The tablet in the kitchen" });
  expect(await outputsOf(browser, "client/kitchen")).toEqual({ waiting: true, administrator: false, connections: 1, code: "482 913", error: [] });
  await expectError(browser.patch("client/kitchen", { outputs: { waiting: { value: false } } }), "not-allowed");

  const connections = browser.subscribe("client/browser-1:outputs.connections.value");
  await connections.ready;
  const tab = await hub.connect("browser-1", { secret: secretOf("browser-1") });
  await settle(browser);
  expect(connections.data).toBe(2);
  tab.close();
  while (connections.data !== 1) await settle(browser);
});

test("a client that gives up while it waits is forgotten, and its name is free", async () => {
  const browser = await connectApproved("browser-1");
  const clients = browser.subscribe({ type: "client@1" });
  const waiting = await openRawClient(hub.url);
  waiting.send(hello("kitchen"));
  await waiting.next();
  await settle(browser);
  expect(Object.keys(clients.data).sort()).toEqual(["client/browser-1", "client/kitchen"]);
  waiting.close();
  while (Object.keys(clients.data).length > 1) await settle(browser);

  const other = await openRawClient(hub.url);
  other.send(hello("kitchen", { secret: "another secret" }));
  expect(await other.next()).toEqual({ op: "waiting" });
});

test("neither secrets nor administrator codes can be read by clients", async () => {
  const code = await hub.createAdministratorCode();
  const browser = await connectApproved("browser-1");
  const unused = await hub.createAdministratorCode();
  const everything = JSON.stringify(await Promise.all(Object.keys(await browser.get({ online: true })).map((id) => browser.get(id))));
  expect(everything).toContain("client/browser-1");
  for (const hidden of [secretOf("browser-1"), code, unused, new Bun.CryptoHasher("sha256").update(secretOf("browser-1")).digest("hex")]) {
    expect(everything).not.toContain(hidden);
  }
});

test("a plugin cannot make an object persistent yet, and is told so", async () => {
  const plugin = await openRawClient(hub.url);
  plugin.send([hello("flow", { adminCode: await hub.createAdministratorCode() })]);
  expect([await plugin.next(), await plugin.next()]).toMatchObject([{ op: "waiting" }, { op: "welcome" }]);
  plugin.send({ op: "set", request: 1, address: "flow/script-1", data: { type: ["script@1"], persist: true } });
  expect(await plugin.next()).toMatchObject({ error: { code: "invalid", message: expect.stringContaining("not built yet") } });
});

test("an approval and the types survive a restart, and only hashes of secrets are saved", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-saved-`);
  const start = () => startTestHub({ approveAll: false, file: `${folder}/framework1.sqlite` });
  let saved = await start();
  try {
    const before = await connectApproved("browser-1", saved);
    before.announce("panel", { type: [{ name: "browser-1.panel@1", outputs: {} }] });
    await settle(before);
    const giveUp = await openRawClient(saved.url);
    giveUp.send(hello("kitchen"));
    await giveUp.next();
    const unused = await saved.createAdministratorCode();
    await saved.stop();

    const files = await Promise.all((await readdir(folder)).map((name) => Bun.file(`${folder}/${name}`).bytes()));
    const text = files.map((bytes) => new TextDecoder("latin1").decode(bytes)).join("\n");
    expect(text).toContain("client/browser-1");
    for (const hidden of [secretOf("browser-1"), unused, unused.replace("-", "")]) expect(text).not.toContain(hidden);

    saved = await start();
    await expectError(saved.connect("browser-1", { secret: "another secret" }), "not-allowed");
    const after = await saved.connect("browser-1", { secret: secretOf("browser-1") });
    expect(await outputsOf(after, "client/browser-1")).toEqual({ waiting: false, administrator: true, connections: 1, error: [] });
    expect(await after.get("type/browser-1.panel@1")).toMatchObject({ owner: "f1", persist: true });
    expect(Object.keys(await after.get({ type: "client@1" }))).toEqual(["client/browser-1"]);
    await expectError(after.get("browser-1/panel"), "not-found");
  } finally {
    await saved.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
});
