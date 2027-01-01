import { afterEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import { holdTimers, startTestHub, type TestHub } from "@f1/test-hub";
import { startPluginServer, type PluginServer, type PluginTimes } from "../src/plugin-server/plugin-server.ts";
import { startFakeTeamSpeak, type FakeTeamSpeak, type FakeTeamSpeakOptions } from "./fake-teamspeak.ts";

let hub: TestHub;
let fake: FakeTeamSpeak;
let plugin: PluginServer;
let browser: Client;

const shortTimes: PluginTimes = { commandEvery: 1, answerWithin: 12_345, retryAfter: 5, rereadEvery: 60_000 };
const anna = { id: 11, name: "Anna", channel: 1 };
const bo = { id: 12, name: "Bo", channel: 2 };
const channels = [{ id: 1, name: "Lobby" }, { id: 7, name: "[cspacer]Games" }, { id: 2, name: "Chess" }, { id: 3, name: "Fast chess", parent: 2 }];

async function run(options: FakeTeamSpeakOptions = {}, times: Partial<PluginTimes> = {}, login?: { name: string; password: string }) {
  hub = await startTestHub({ plugins: ["teamspeak"] });
  browser = await hub.connect("browser-1");
  fake = await startFakeTeamSpeak({ people: [anna, bo, { id: 13, name: "F1", channel: 1, isQuery: true }], channels, ...options });
  await hub.configure("teamspeak/connection", { address: "127.0.0.1", queryPort: fake.port, ...(login && { queryName: login.name, queryPassword: login.password }) });
  plugin = startPluginServer({ f1: await hub.connect("teamspeak"), times: { ...shortTimes, ...times } });
}

afterEach(async () => {
  plugin.stop();
  await fake.stop();
  await hub.stop();
});

async function waitUntil(condition: () => boolean) {
  while (!condition()) await Bun.sleep(1);
}

async function waitUntilAsync(condition: () => Promise<boolean>) {
  while (!(await condition())) await Bun.sleep(1);
}

/** Follows an object, and tells what its outputs are. */
async function follow(name: string) {
  const subscription = browser.subscribe(`teamspeak/${name}` as const);
  await subscription.ready;
  const values = () => Object.fromEntries(Object.entries((subscription.data as LiveObject | undefined)?.outputs ?? {}).flatMap(([output, state]) => (state?.value === undefined || output === "error" ? [] : [[output, state.value]])));
  return { get data() { return subscription.data as LiveObject | undefined; }, values, until: (expected: object) => waitUntil(() => Bun.deepEquals(values(), expected)) };
}

/** What happens to an object, in order, such as `came Anna`. */
async function eventsOf(name: string) {
  const happened: string[] = [];
  for (const output of ["came", "left"]) {
    const subscription = browser.subscribe(`teamspeak/${name}:outputs.${output}`);
    subscription.onEvent(({ data }) => happened.push(`${output} ${data}`));
    await subscription.ready;
  }
  return happened;
}

const pluginError = async () => ((await browser.get("plugin/teamspeak:outputs.error.value").catch(() => [])) as string[] | undefined) ?? [];

test("the server has how many people are there, who, and all channels, without spacers and programs", async () => {
  await run();
  const server = await follow("server");
  await server.until({ connected: true, people: 2, guests: ["Anna", "Bo"], channels: ["Lobby", "Chess", "Fast chess"] });
  expect(server.data!.name).toBe("Made-up server");
});

test("each channel has those who are in it, also when it is empty, and leads to what it is a part of", async () => {
  await run();
  await (await follow("channel/2")).until({ people: 1, guests: ["Bo"] });
  const inner = await follow("channel/3");
  await inner.until({ people: 0, guests: [] });
  expect(inner.data).toMatchObject({ name: "Fast chess", tags: { "part-of": ["teamspeak/channel/2"] } });
  expect((await follow("channel/1")).data!.tags).toEqual({ "part-of": ["teamspeak/server"] });
  expect((await follow("channel/7")).data).toBeUndefined();
});

test("only the number of people is recorded", async () => {
  await run();
  await (await follow("channel/1")).until({ people: 1, guests: ["Anna"] });
  for (const object of ["server", "channel/1"]) {
    const { outputs } = await browser.describe(`teamspeak/${object}`);
    expect(Object.entries(outputs ?? {}).filter(([, output]) => (output as { recording?: string }).recording).map(([name]) => name)).toEqual(["people"]);
  }
});

test("somebody who comes, moves and leaves is an event with the name, and moving is one only to the channels", async () => {
  await run();
  const server = await follow("server");
  await (await follow("channel/3")).until({ people: 0, guests: [] });
  const [onServer, inLobby, inChess] = [await eventsOf("server"), await eventsOf("channel/1"), await eventsOf("channel/2")];
  const cleo = { id: 14, name: "Cleo & co", channel: 1 };
  fake.people = [...fake.people, cleo];
  fake.notify("notifycliententerview");
  await waitUntil(() => onServer.length === 1 && inLobby.length === 1);
  expect(server.values().people).toBe(3);
  fake.people = [anna, bo, { ...cleo, channel: 2 }];
  fake.notify("notifyclientmoved");
  await waitUntil(() => inChess.length === 1 && inLobby.length === 2);
  fake.people = [anna, bo];
  fake.notify("notifyclientleftview");
  await waitUntil(() => onServer.length === 2 && inChess.length === 2);
  expect({ onServer, inLobby, inChess }).toEqual({ onServer: ["came Cleo & co", "left Cleo & co"], inLobby: ["came Cleo & co", "left Cleo & co"], inChess: ["came Cleo & co", "left Cleo & co"] });
});

test("a channel that is made, renamed or removed is followed", async () => {
  await run();
  const server = await follow("server");
  await (await follow("channel/3")).until({ people: 0, guests: [] });
  fake.channels = [{ id: 1, name: "Hall" }, { id: 2, name: "Chess" }, { id: 9, name: "New" }];
  fake.notify("notifychanneledited");
  await waitUntil(() => Bun.deepEquals(server.values().channels, ["Hall", "Chess", "New"]));
  const made = await follow("channel/9");
  await made.until({ people: 0, guests: [] });
  expect((await follow("channel/1")).data!.name).toBe("Hall");
  expect((await follow("channel/3")).data).toBeUndefined();
});

test("a new name is found without being told, and nobody has left", async () => {
  await run({}, { rereadEvery: 20 });
  const server = await follow("server");
  await waitUntil(() => server.values().people === 2);
  const happened = await eventsOf("server");
  fake.people = [{ ...anna, name: "Anna away" }, bo];
  fake.name = "New name";
  await waitUntil(() => Bun.deepEquals(server.values().guests, ["Anna away", "Bo"]) && server.data!.name === "New name");
  expect(happened).toEqual([]);
});

test("without contact, nobody knows who is there, and it comes back by itself without anybody having come", async () => {
  await run();
  const [server, lobby] = [await follow("server"), await follow("channel/1")];
  await waitUntil(() => server.values().people === 2 && lobby.values().people === 1);
  const happened = await eventsOf("server");
  await fake.stop();
  await server.until({ connected: false, channels: ["Lobby", "Chess", "Fast chess"] });
  await lobby.until({});
  await waitUntil(() => hub !== undefined && fake.connections === 0);
  while ((await pluginError()).length === 0) await Bun.sleep(1);
  fake.people = [bo];
  await fake.start();
  await waitUntil(() => server.values().connected === true && server.values().people === 1);
  while ((await pluginError()).length > 0) await Bun.sleep(1);
  expect(happened).toEqual([]);
});

test("a server that says nothing any longer is discovered", async () => {
  const limits = holdTimers(shortTimes.answerWithin);
  await run({}, { rereadEvery: 20 });
  const server = await follow("server");
  await waitUntil(() => server.values().connected === true);
  fake.isSilent = true;
  await waitUntil(() => {
    if (limits.waiting > 0) limits.pass();
    return server.values().connected === false;
  });
  limits.release();
  expect((await pluginError())[0]).toContain("did not answer");
});

for (const { about, shutsOut, pause } of [
  { about: "that is flooded", shutsOut: { by: "flooding", extra: "please wait 7 seconds" }, pause: 8000 },
  { about: "that has banned F1", shutsOut: { by: "ban", extra: "you may retry in 393 seconds" }, pause: 394_000 },
  { about: "that is flooded and gives no time", shutsOut: { by: "flooding" }, pause: 60_000 },
] as const) {
  test(`a server ${about} is left alone until the time has passed`, async () => {
    const pauses = holdTimers(pause);
    try {
      // Not the length of a pause.
      await run({}, { rereadEvery: 54_321 });
      const server = await follow("server");
      await waitUntil(() => server.values().connected === true);
      fake.shutsOut = shutsOut;
      const before = fake.attempts;
      // F1 itself can have timers of the same length.
      const others = pauses.waiting;
      if (shutsOut.by === "ban") fake.disconnect();
      else fake.notify("notifyclientmoved");
      // Being banned is only discovered by connecting.
      const allowed = before + (shutsOut.by === "ban" ? 1 : 0);
      await waitUntil(() => pauses.waiting > others || fake.attempts > allowed);
      expect(fake.attempts).toBe(allowed);
      if ("extra" in shutsOut) await waitUntilAsync(async () => (await pluginError())[0]?.includes(shutsOut.extra) === true);
      await waitUntil(() => server.values().connected === false);
      fake.shutsOut = undefined;
      pauses.pass();
      await waitUntil(() => server.values().connected === true);
      expect(fake.attempts).toBe(allowed + 1);
    } finally {
      pauses.release();
    }
  });
}

test("with a login, it reads what guests may not", async () => {
  const login = { name: "f1 reader", password: "a|b c" };
  await run({ allowsGuests: false, login }, {}, login);
  const server = await follow("server");
  await waitUntil(() => server.values().people === 2);
});

test("a wrong login is tried only once, and the password is not shown", async () => {
  await run({ allowsGuests: false, login: { name: "f1", password: "right" } }, {}, { name: "f1", password: "wrong-one" });
  await (await follow("server")).until({ connected: false });
  while ((await pluginError()).length === 0) await Bun.sleep(1);
  await Bun.sleep(60);
  expect(fake.commands).toEqual(["login"]);
  const [problem] = await pluginError();
  expect(problem).toContain("query name");
  expect(problem).not.toContain("wrong-one");
});

test("a guest who may not read is told what to do", async () => {
  await run({ allowsGuests: false });
  while ((await pluginError()).length === 0) await Bun.sleep(1);
  expect((await pluginError())[0]).toMatch(/may not read.*query name/);
});

test("a login that is corrected is used at once, and then nobody has come", async () => {
  const login = { name: "f1", password: "right" };
  await run({ allowsGuests: false, login }, {}, { ...login, password: "wrong-one" });
  const server = await follow("server");
  while ((await pluginError()).length === 0) await Bun.sleep(1);
  const happened = await eventsOf("server");
  await hub.configure("teamspeak/connection", { queryPassword: "right" });
  await waitUntil(() => server.values().people === 2);
  while ((await pluginError()).length > 0) await Bun.sleep(1);
  expect(happened).toEqual([]);
});

test("another server takes the place of the one before, and nobody has come or left", async () => {
  const other = await startFakeTeamSpeak({ name: "Other", people: [{ id: 21, name: "Cleo", channel: 4 }], channels: [{ id: 4, name: "Hall" }] });
  try {
    await run();
    const server = await follow("server");
    await waitUntil(() => server.values().people === 2);
    const happened = await eventsOf("server");
    await hub.configure("teamspeak/connection", { queryPort: other.port });
    await server.until({ connected: true, people: 1, guests: ["Cleo"], channels: ["Hall"] });
    await waitUntil(() => fake.connections === 0);
    expect((await follow("channel/1")).data).toBeUndefined();
    expect(happened).toEqual([]);
  } finally {
    await other.stop();
  }
});

test("without an address there is no server, and when it is taken away, nobody knows who is there", async () => {
  await run();
  const server = await follow("server");
  await waitUntil(() => server.values().people === 2);
  await hub.configure("teamspeak/connection", { address: null });
  await server.until({ connected: false, channels: ["Lobby", "Chess", "Fast chess"] });
  while (!(await pluginError())[0]?.startsWith("The address of the TeamSpeak server is missing")) await Bun.sleep(1);
});

test("it sends only what reads, and not faster than it may", async () => {
  await run({}, { commandEvery: 30 });
  const began = performance.now();
  const server = await follow("server");
  await waitUntil(() => server.values().people === 2);
  for (let count = 0; count < 50; count++) fake.notify("notifyclientmoved");
  await Bun.sleep(150);
  expect(fake.commands.length).toBeLessThanOrEqual((performance.now() - began) / 30 + 8);
  expect(new Set(fake.commands.map((command) => command.split(" ")[0]!))).toEqual(new Set(["use", "servernotifyregister", "serverinfo", "channellist", "clientlist"]));
});
