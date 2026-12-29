import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { connect, type Client, type LiveObject } from "@f1/sdk";
import { startServer } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";

const app = { name: "zoo", title: "The Zoo", shortTitle: "Zoo", groupBy: "animal" };
const endings: (() => unknown)[] = [];
let dataFolder: string;
let owner: Client;
let address: string;
/** What the made-up folder of F1 has. */
let folder: { current: string; news: string[]; hasUnfinished: boolean };
let steps: string[];
let lookEvery = 10;
let prepare: () => Promise<void>;
let tell: () => void;

beforeEach(async () => {
  dataFolder = await mkdtemp(`${tmpdir()}/f1-updating-`);
  endings.push(() => rm(dataFolder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 }));
  folder = { current: "a1", news: [], hasUnfinished: false };
  steps = [];
  prepare = async () => {};
  await startWith();
});
async function startWith() {
  const versions = {
    current: async () => folder.current,
    newsSince: async (version: string) => (version === folder.current ? [] : folder.news),
    hasUnfinished: async () => folder.hasUnfinished,
    onChange: (listener: () => void) => ((tell = listener), () => (tell = () => {})),
  };
  const updates = { running: "a1", release: "2026-12-28.3", versions, prepare: async () => (steps.push("prepare"), prepare()), restart: () => void steps.push("restart") };
  const server = await startServer({ app, port: 0, plugins: [], dataFolder, updates, times: { lookEvery } });
  address = server.address;
  endings.push(server.stop);
  owner = await connectApproved(server.address, dataFolder);
  endings.push(owner.close);
}
afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

const outputs = async () => ((await owner.get("f1/update")) as LiveObject).outputs;
const valueOf = async (name: string) => (await outputs())[name]?.value;
async function until(isTrue: () => Promise<boolean>) {
  while (!(await isTrue())) await Bun.sleep(5);
}
const update = (by = owner) => by.call("f1/update:calls.update", {}).then(() => "done", ({ code }) => code);
async function commit(...news: string[]) {
  folder = { ...folder, current: "b2", news };
  await until(async () => ((await valueOf("news")) as string[]).length === news.length);
}

test("it tells which version runs, and what is new when there is something", async () => {
  expect(await valueOf("version")).toBe("a1");
  expect(await valueOf("release")).toBe("2026-12-28.3");
  expect(await valueOf("news")).toEqual([]);
  expect(await update()).toBe("not-found");
  await commit("The second", "The first");
  expect(await valueOf("news")).toEqual(["The second", "The first"]);
  expect(await valueOf("version")).toBe("a1");
});

test("administrators are told about each new version", async () => {
  const told = async () => {
    const ids = Object.keys(await owner.get({ type: "notification@1" }));
    return Promise.all(ids.map(async (id) => ((await owner.get(id)) as LiveObject).outputs));
  };
  expect(await told()).toEqual([]);
  await commit("The second", "The first");
  await until(async () => (await told()).length === 1);
  expect((await told())[0]).toMatchObject({ title: { value: "There is a new version of The Zoo" }, text: { value: "The second\nThe first" }, to: { value: ["role:administrator"] }, leadsTo: { value: "#/admin" } });
  await owner.call("f1/notifications:calls.close", { id: Object.keys(await owner.get({ type: "notification@1" }))[0] });
  await commit("The third", "The second", "The first");
  await until(async () => (await told()).length === 1);
  await commit();
  await until(async () => (await told()).length === 0);
});

test("F1 is restarted when the new version has been prepared", async () => {
  await commit("New");
  let finish = () => {};
  prepare = () => new Promise((done) => (finish = done));
  expect(await update()).toBe("done");
  expect(await valueOf("isUpdating")).toBe(true);
  expect(await update()).toBe("conflict");
  await until(async () => steps.length > 0);
  expect(steps).toEqual(["prepare"]);
  finish();
  await until(async () => steps.length === 2);
  expect(steps).toEqual(["prepare", "restart"]);
});

test("when it cannot be prepared, F1 goes on and says why, and it can be tried again", async () => {
  await commit("New");
  prepare = () => Promise.reject(new Error("A bracket is missing"));
  await update();
  await until(async () => (await valueOf("isUpdating")) === false);
  expect(await valueOf("error")).toEqual([expect.stringContaining("A bracket is missing")]);
  expect(steps).toEqual(["prepare"]);
  prepare = async () => {};
  expect(await update()).toBe("done");
  await until(async () => steps.includes("restart"));
});

test("what is not finished is never taken, also when it comes while the new version is prepared", async () => {
  await commit("New");
  folder.hasUnfinished = true;
  // Before F1 has looked again, too.
  expect(await update()).toBe("conflict");
  await until(async () => (await valueOf("hasUnfinished")) === true);
  folder.hasUnfinished = false;
  await until(async () => (await valueOf("hasUnfinished")) === false);
  prepare = async () => void (folder.hasUnfinished = true);
  expect(await update()).toBe("done");
  await until(async () => ((await valueOf("error")) as string[]).length === 1);
  expect(steps).toEqual(["prepare"]);
});

test("it is told at once when the folder says that it has changed", async () => {
  // Those that are tried here do not wait for the next time that F1 looks by itself.
  lookEvery = 60_000;
  await endings.splice(1).reverse().reduce(async (before, end) => (await before, void (await end())), Promise.resolve());
  await startWith();
  folder = { ...folder, current: "b2", news: ["New"] };
  tell();
  await until(async () => ((await valueOf("news")) as string[]).length === 1);
  lookEvery = 10;
});

test("only an administrator can do it", async () => {
  await commit("New");
  const other = connect({ url: address.replace("http", "ws"), name: "tablet", secret: "made-up", onWaiting: () => {} });
  await until(async () => (await owner.get("client/tablet").catch(() => undefined)) !== undefined);
  await owner.call("client/tablet:calls.approve", {});
  const tablet = await other;
  endings.push(tablet.close);
  expect(await update(tablet)).toBe("not-allowed");
  expect(steps).toEqual([]);
});
