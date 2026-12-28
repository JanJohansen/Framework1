import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { F1Error, type Client, type EarlierHistory, type HistoryPeriod, type LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, outputsOf, startWaiting } from "./approving.ts";
import { expectError, settle, until } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";

// F1 asks the owner of an output about the time in which it knows nothing of it.
let hub: TestHub;
let administrator: Client;
let folder: string;

const start = () => startTestHub({ approveAll: false, file: join(folder, "saved.db"), times: { offlineAfter: 20, historyAfter: 15 } });
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "f1-earlier-"));
  hub = await start();
  administrator = await connectAdministrator(hub, "browser-1");
});
afterEach(async () => {
  await hub.stop();
  await rm(folder, { recursive: true, force: true });
});

async function connectApproved(name: string): Promise<Client> {
  const { connected } = await startWaiting(hub, name);
  await administrator.call(`client/${name}:calls.approve`);
  return connected;
}

const definition = {
  outputs: {
    temperature: { portType: "state", valueType: "number@1", recording: true },
    pressed: { portType: "event", valueType: "string@1", recording: true },
    note: { portType: "state", valueType: "string@1" },
  },
} as const;

type Asked = [output: string, period: HistoryPeriod];
/** Announces an object that answers with this, and remembers what it was asked. */
function announce(owner: Client, answer: (output: string, period: HistoryPeriod) => EarlierHistory | Promise<EarlierHistory>, name = "a") {
  const asked: Asked[] = [];
  const object = owner.announce(name, {
    type: ["thing@1"],
    definition,
    outputs: { temperature: { value: 20 }, note: { value: "x" } },
    onHistory(output, period) {
      asked.push([output, period]);
      return answer(output, period);
    },
  });
  return { object, asked };
}
/** The same, for a test that counts the outputs of one round. F1 asks only about what is old enough, so outputs that are a millisecond apart can come in two rounds. */
async function announceInOneRound(owner: Client, answer: Parameters<typeof announce>[1]) {
  setSystemTime(new Date());
  try {
    announce(owner, answer);
    await settle(owner);
  } finally {
    setSystemTime();
  }
}
const nothing: EarlierHistory = { entries: [] };
const entriesOf = async (output: string, id = "acme/a") => (await administrator.get(`${id}:outputs.${output}`, { history: {} })).entries;
/** What the hub says about how far it is. */
const fetching = async () => {
  const { toFetch, notFetched } = await outputsOf(administrator, "f1/history");
  return { toFetch, notFetched };
};

test("what the owner knows from before is in the history, before what F1 has recorded", async () => {
  const acme = await connectApproved("acme");
  const early = Date.now() - 5000;
  const { asked } = announce(acme, (output) => ({ entries: output === "temperature" ? [{ ts: early, value: 18 }, { ts: early + 100, value: 19 }] : [{ ts: early, value: "short" }] }));
  await until(async () => (await entriesOf("temperature")).length === 3);
  expect((await entriesOf("temperature")).map((entry) => "value" in entry && entry.value)).toEqual([18, 19, 20]);
  await until(async () => (await entriesOf("pressed")).length === 1);
  // Only what is recorded is asked about, once each.
  await Bun.sleep(50);
  expect(asked.map(([output]) => output).sort()).toEqual(["pressed", "temperature"]);
  const [, period] = asked[0]!;
  expect((period.to - period.from) / 86_400_000).toBeCloseTo(1825, 0);
});

test("an answer can be about a part, and F1 then asks about the rest, also after a restart", async () => {
  const pieces: HistoryPeriod[] = [];
  const answer = async (output: string, period: HistoryPeriod): Promise<EarlierHistory> => {
    if (output !== "temperature") return nothing;
    pieces.push(period);
    if (pieces.length === 3) return new Promise(() => {});
    return { entries: [{ ts: period.from, value: pieces.length }], to: period.from + 1000 };
  };
  announce(await connectApproved("acme"), answer);
  await until(() => pieces.length === 3);
  expect(pieces[1]).toEqual({ from: pieces[0]!.from + 1000, to: pieces[0]!.to });
  await hub.stop();
  hub = await start();
  administrator = await hub.connect("browser-1", { secret: "secret of browser-1" });
  const again: Asked[] = announce(await hub.connect("acme", { secret: "secret of acme" }), () => nothing).asked;
  await until(() => again.some(([output]) => output === "temperature"));
  expect(again.filter(([output]) => output === "temperature")[0]![1].from).toBe(pieces[2]!.from);
});

test("an event from before starts nothing", async () => {
  const acme = await connectApproved("acme");
  const heard: unknown[] = [];
  const subscription = administrator.subscribe("acme/a:outputs.pressed");
  subscription.onEvent((event) => heard.push(event.data));
  const early = Date.now() - 5000;
  const { object } = announce(acme, (output) => ({ entries: output === "pressed" ? [{ ts: early, value: "early" }] : [] }));
  await until(async () => (await entriesOf("pressed")).length === 1);
  (object as { emit(output: string, data: unknown): void }).emit("pressed", "now");
  await until(() => heard.length > 0);
  expect(heard).toEqual(["now"]);
});

test("an owner that fails is asked again later, and does not hold up others", async () => {
  let isWorking = false;
  const failing = announce(await connectApproved("acme"), () => {
    if (!isWorking) throw new Error("No connection");
    return nothing;
  });
  const other = announce(await connectApproved("other"), () => nothing);
  await until(() => other.asked.length === 2);
  await until(async () => ((await fetching()).notFetched as unknown[]).length === 2);
  expect((await fetching()).notFetched).toContainEqual({ address: "acme/a:outputs.temperature", reason: "No connection" });
  isWorking = true;
  await until(async () => ((await fetching()).notFetched as unknown[]).length === 0 && (await fetching()).toFetch === 0);
  const count = failing.asked.length;
  await Bun.sleep(50);
  expect(failing.asked.length).toBe(count);
}, 10_000);

test("outputs that fail every time do not hold up the others of the same owner", async () => {
  const names = ["a", "b", "c", "d", "e"];
  const acme = await connectApproved("acme");
  const asked = new Set<string>();
  const outputs = Object.fromEntries(names.map((name) => [name, { portType: "state", valueType: "number@1", recording: true }]));
  acme.announce("many", {
    type: ["thing@1"],
    definition: { outputs },
    outputs: Object.fromEntries(names.map((name) => [name, { value: 1 }])),
    onHistory(output: string) {
      asked.add(output);
      if (output !== "e") throw new Error("Never works");
      return nothing;
    },
  } as never);
  await until(() => asked.size === names.length);
  await until(async () => (await fetching()).toFetch === 0 && ((await fetching()).notFetched as unknown[]).length === 4);
}, 10_000);

test("an output that the owner has no history of is not asked about again, and stays unknown", async () => {
  const { asked } = announce(await connectApproved("acme"), () => {
    throw new F1Error("not-found", "There is none");
  });
  await until(() => asked.length === 2);
  await Bun.sleep(60);
  expect(asked).toHaveLength(2);
  expect((await fetching()).notFetched).toEqual([]);
  expect(await entriesOf("temperature")).toHaveLength(1);
});

for (const [what, answer, reason] of [
  ["is no list", { entries: 5 }, "must have a list of entries"],
  ["is not in the order of time", { entries: [{ ts: 5, value: 1 }, { ts: 4, value: 2 }] }, "order of time"],
  ["has an entry without a time", { entries: [{ value: 1 }] }, "time"],
  ["has an entry that says nothing", { entries: [{ ts: 5 }] }, "value"],
  ["has a compacted entry without numbers", { entries: [{ ts: 5, until: 6, known: 1, count: 0 }] }, "average"],
  ["does not get any further", { entries: [], to: 0 }, "further"],
] as const) {
  test(`an answer that ${what} is refused`, async () => {
    announce(await connectApproved("acme"), () => answer as never);
    await until(async () => ((await fetching()).notFetched as unknown[]).length > 0);
    expect(((await fetching()).notFetched as { reason: string }[])[0]!.reason).toContain(reason);
    expect(await entriesOf("temperature")).toHaveLength(1);
  }, 10_000);
}

test("it tells how many are done and left, and when it was finished", async () => {
  const acme = await connectApproved("acme");
  const answers: (() => void)[] = [];
  await announceInOneRound(acme, () => new Promise((resolve) => answers.push(() => resolve(nothing))));
  const status = () => outputsOf(administrator, "f1/history");
  await until(() => answers.length === 1);
  await until(async () => (await status()).toFetch === 2);
  expect(await status()).toMatchObject({ fetched: 0, waiting: 0 });
  answers[0]!();
  await until(async () => (await status()).fetched === 1);
  expect(await status()).toMatchObject({ toFetch: 1 });
  await until(() => answers.length === 2);
  const before = Date.now();
  answers[1]!();
  await until(async () => (await status()).toFetch === 0 && ((await status()).fetchedAt as number) >= before);
  expect(await status()).toMatchObject({ fetched: 2, waiting: 0 });
});

test("what an owner that has gone was not asked about waits, and is not taken for finished", async () => {
  const acme = await connectApproved("acme");
  await announceInOneRound(acme, () => new Promise(() => {}));
  await until(async () => (await fetching()).toFetch === 2);
  acme.close();
  await until(async () => (await outputsOf(administrator, "f1/history")).waiting === 2);
});

test("an administrator can have it fetched again", async () => {
  const acme = await connectApproved("acme");
  const { asked } = announce(acme, () => nothing);
  await until(() => asked.length === 2);
  await until(async () => (await fetching()).toFetch === 0);
  await expectError(acme.call("f1/history:calls.fetchAgain"), "not-allowed");
  await administrator.call("f1/history:calls.fetchAgain");
  // An event is known not to have happened when the owner has said so.
  await until(() => asked.length === 3);
  expect(asked[2]![0]).toBe("temperature");
});

test("as messages: the owner gets a question about the output and the time, and an object without it is never asked", async () => {
  const owner = await connectApproved("raw").then((client) => (client.close(), connectRawClient(hub.url, "raw", "secret of raw")));
  const data = { type: ["thing@1"], definition: { outputs: { temperature: { ...definition.outputs.temperature } } }, outputs: { temperature: { value: 20 } } };
  owner.send({ op: "set", address: "raw/without", data });
  owner.send({ op: "set", address: "raw/with", data: { ...data, givesHistory: true } });
  const question = (await owner.next()) as { request: number; from: number; to: number };
  expect(question).toEqual({ op: "history", request: expect.any(Number), address: "raw/with:outputs.temperature", from: expect.any(Number), to: expect.any(Number) } as never);
  owner.send({ op: "reply", request: question.request, data: { entries: [{ ts: question.to - 10, value: 5 }] } });
  await until(async () => (await entriesOf("temperature", "raw/with")).length === 2);
  expect(((await administrator.get("raw/with")) as LiveObject).givesHistory).toBe(true);
  owner.close();
  await settle(administrator);
});
