import { afterEach, beforeEach, expect, test } from "bun:test";
import { hostname } from "node:os";
import { connect } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError } from "./helpers.ts";

let hub: TestHub;

beforeEach(async () => {
  hub = await startTestHub();
});

afterEach(async () => {
  await hub.stop();
});

/** Opens a WebSocket as a page from `origin` would do it, and tells whether the hub accepted it. */
function isAccepted(headers: Record<string, string>): Promise<boolean> {
  const socket = new WebSocket(hub.url, { headers } as unknown as string[]);
  return new Promise((resolve) => {
    socket.onopen = () => {
      socket.close();
      resolve(true);
    };
    socket.onerror = () => resolve(false);
  });
}

test("a page from another website cannot connect", async () => {
  const { port, host } = new URL(hub.url);
  expect(await isAccepted({})).toBe(true);
  expect(await isAccepted({ origin: `http://${host}` })).toBe(true);
  expect(await isAccepted({ origin: `http://localhost:${port}`, host: `localhost:${port}` })).toBe(true);
  // From another device in the home, by address or by the name of the computer.
  const computer = hostname().toLowerCase();
  for (const name of ["192.168.1.20", "[fd00::20]", computer, `${computer}.local`]) {
    expect(await isAccepted({ origin: `http://${name}:${port}`, host: `${name}:${port}` })).toBe(true);
  }

  expect(await isAccepted({ origin: "https://example.com" })).toBe(false);
  // Another program on the same computer that serves a page.
  expect(await isAccepted({ origin: "http://localhost:1", host: `localhost:${port}` })).toBe(false);
  // A page on another device in the home.
  expect(await isAccepted({ origin: "http://192.168.1.30", host: `192.168.1.20:${port}` })).toBe(false);
  // A website whose name has been made to lead to this computer.
  for (const name of ["example.com", `${computer}.example.com`, "192.168.1.20.example.com"]) {
    expect(await isAccepted({ origin: `http://${name}:${port}`, host: `${name}:${port}` })).toBe(false);
  }
  // A page in a sandbox, or a file.
  expect(await isAccepted({ origin: "null" })).toBe(false);
});

test("a program that F1 has started connects without arguments", async () => {
  const environment = { F1_ADDRESS: hub.url, F1_NAME: "flow", F1_SECRET: "made-up" };
  Object.assign(process.env, environment);
  try {
    const client = await connect();
    expect(client.announce("script-1", { type: ["script@1"] }).id).toBe("flow/script-1");
    client.close();
  } finally {
    for (const name of Object.keys(environment)) delete process.env[name];
  }
});

test("a page connects to where it came from, and keeps the name it makes the first time", async () => {
  // Over plain HTTP, browsers leave out the rest of `crypto`, except on the computer itself.
  const complete = globalThis.crypto;
  const getRandomValues = complete.getRandomValues.bind(complete);
  Object.defineProperty(globalThis, "crypto", { value: { getRandomValues }, configurable: true, writable: true });
  const saved = new Map<string, string>();
  const { host } = new URL(hub.url);
  const browser = {
    location: { protocol: "http:", host },
    localStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) },
  };
  Object.assign(globalThis, browser);
  try {
    const names: string[] = [];
    for (const _ of ["first", "second"]) {
      const page = await connect();
      names.push(page.announce("panel", { type: ["panel@1"] }).id);
      page.close();
    }
    expect(names[0]).toMatch(/^browser-[0-9a-f]{4}\/panel$/);
    expect(names[1]).toBe(names[0]!);
    expect([...saved.values()].some((value) => /^[0-9a-f]{64}$/.test(value))).toBe(true);
  } finally {
    Object.defineProperty(globalThis, "crypto", { value: complete, configurable: true, writable: true });
    for (const name of Object.keys(browser)) delete (globalThis as Record<string, unknown>)[name];
  }
});

test("a page in a browser that refuses to save anything can still connect, and is somebody new the next time", async () => {
  const refuse = () => {
    throw new Error("The browser does not allow this");
  };
  const { host } = new URL(hub.url);
  Object.assign(globalThis, { location: { protocol: "http:", host } });
  try {
    const names: string[] = [];
    // Some refuse as soon as somebody looks at it, and others only when something is to be saved.
    for (const storage of [{ get: refuse }, { value: { getItem: () => null, setItem: refuse } }]) {
      Object.defineProperty(globalThis, "localStorage", { ...storage, configurable: true });
      const page = await connect();
      names.push(page.announce("panel", { type: ["panel@1"] }).id);
      page.close();
    }
    expect(names).toEqual([expect.stringMatching(/^browser-[0-9a-f]{4}\/panel$/), expect.stringMatching(/^browser-[0-9a-f]{4}\/panel$/)]);
  } finally {
    for (const name of ["location", "localStorage"]) delete (globalThis as Record<string, unknown>)[name];
  }
});

test("a program that says neither where F1 is nor what it is called is told so", async () => {
  expect(await expectError(connect(), "invalid")).toContain("url");
  expect(await expectError(connect({ url: hub.url }), "invalid")).toContain("name");
});
