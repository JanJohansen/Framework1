import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import { followModelAccess, listModels, messageIn, proxyId, requestTo, type ModelAccess } from "@f1/model-providers-sdk/connection";
import { startMadeUpModel, type MadeUpModel } from "@f1/model-providers-sdk/testing";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { oneAddress } from "../src/plugin-server/addresses.ts";
import { startModelProviders, type ModelProviders } from "../src/plugin-server/model-providers.ts";

const access = { rules: { plugin: { typeRules: [{ type: "model-providers.proxy", level: "change" as const }] }, developer: { typeRules: [{ type: "model-provider", level: "use" as const }] } } };
const secret = "very-secret";
const pluginSecret = "made-up plugin";

let folder: string;
let hub: TestHub;
let owner: Client;
let started: ModelProviders;
let models: MadeUpModel[];

const open = async () => {
  hub = await startTestHub({ plugins: ["model-providers", "simple-harness", "pi"], file: `${folder}/core.db`, access, pluginSecret });
  owner = await hub.connectAdministrator();
};
/** With the role Plugin. */
const connectPlugin = (name: string) => hub.connect(name, { secret: pluginSecret });
const startPlugin = async () => {
  const f1 = await connectPlugin("model-providers");
  started = await startModelProviders(f1, { lookEvery: 1e8, retryTimes: [1e8] });
  return f1;
};
beforeEach(async () => {
  models = [];
  folder = await mkdtemp(`${tmpdir()}/f1-model-providers-`);
  await open();
  await startPlugin();
});
afterEach(async () => {
  await started.stop();
  await hub.stop();
  await Promise.all(models.map((model) => model.stop()));
  await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});

const until = async (isSo: () => boolean | Promise<boolean>) => {
  while (!(await isSo())) await Bun.sleep(2);
};
const madeUp = (...names: string[]) => {
  const model = startMadeUpModel(undefined, { models: names });
  models.push(model);
  return model;
};
const outputs = async (id: string) => ((await owner.get(id)) as LiveObject).outputs;
const value = async (id: string, name: string) => (await outputs(id))[name]?.value;
const problems = async (id: string) => ((await value(id, "error")) ?? []) as string[];
/** Adds one, and waits until it has been asked for its models. */
async function add(name: string, address: string, config: Record<string, unknown> = {}): Promise<string> {
  const id = (await owner.call(`${proxyId}:calls.create`, { name, address })) as string;
  if (Object.keys(config).length > 0) await owner.patch(id, { config });
  await owner.call(`${id}:calls.look`);
  return id;
}
const connect = async (client?: Client) => (await (client ?? (await connectPlugin("simple-harness"))).call(`${proxyId}:calls.connect`)) as ModelAccess;
async function ask(from: ModelAccess, model: string, signal?: AbortSignal) {
  const { url, headers } = requestTo(from, "/chat/completions");
  const response = await fetch(url, { method: "POST", headers, signal, body: JSON.stringify({ model, messages: [{ role: "user", content: "Hello" }], stream: true }) });
  return { status: response.status, text: await response.text() };
}

test("a model provider says which models it has, and its key is sent and shown to nobody", async () => {
  const model = madeUp("made-up/loaded", "made-up/other");
  const id = await add("Unsloth", `${model.address}/`, { key: secret });
  expect(id).toBe("model-providers/unsloth");
  expect(await value(id, "isReachable")).toBe(true);
  expect(await value(id, "models")).toEqual(["made-up/loaded", "made-up/other"]);
  expect(model.keys.at(-1)).toBe(`Bearer ${secret}`);
  const developer = await hub.connect("browser-1");
  expect(JSON.stringify(await developer.get(id))).not.toContain(secret);
});

test("a request goes to the model provider in the name of the model, with the real key and not the temporary one", async () => {
  const [first, second] = [madeUp("same/model"), madeUp("same/model")];
  await add("First", first.address, { key: "first-key" });
  await add("Second", second.address, { key: "second-key" });
  const access = await connect();
  expect((await listModels(access)).map(({ id }) => id)).toEqual(["first:same/model", "second:same/model"]);
  const { status, text } = await ask(access, "second:same/model");
  expect(status).toBe(200);
  expect(text).toContain("Fine.");
  expect(first.asked).toHaveLength(0);
  expect(second.asked.map(({ model }) => model)).toEqual(["same/model"]);
  expect(second.keys.at(-1)).toBe("Bearer second-key");
  expect(JSON.stringify(access)).not.toContain("second-key");
});

test("the answer is sent on piece by piece", async () => {
  const model = madeUp("made-up/model");
  await add("Unsloth", model.address);
  const rest = Promise.withResolvers<string>();
  model.answerWith(() => ({ says: "Now", saysLater: rest.promise }));
  const { url, headers } = requestTo(await connect(), "/chat/completions");
  const response = await fetch(url, { method: "POST", headers, body: JSON.stringify({ model: "unsloth:made-up/model", messages: [{ role: "user", content: "Hello" }] }) });
  const reader = response.body!.getReader();
  let text = "";
  while (!text.includes("Now")) text += new TextDecoder().decode((await reader.read()).value);
  expect(text).not.toContain("later");
  rest.resolve("later");
  for (let piece = await reader.read(); !piece.done; piece = await reader.read()) text += new TextDecoder().decode(piece.value);
  expect(text).toContain("later");
});

test("a request that is given up is given up at the model provider too", async () => {
  const model = madeUp("made-up/model");
  await add("Unsloth", model.address);
  const access = await connect();
  for (const answer of [{ saysLater: new Promise<string>(() => {}), says: "Begun" }, new Promise<never>(() => {})]) {
    model.answerWith(() => answer);
    const control = new AbortController();
    const before = model.asked.length;
    const asking = ask(access, "unsloth:made-up/model", control.signal).catch(() => "given up");
    await until(() => model.asked.length > before);
    control.abort();
    expect(await asking).toBe("given up");
    await until(() => model.givenUp() > before);
  }
});

test("a wrong temporary key is refused, and only the models and the chat can be reached", async () => {
  const model = madeUp("made-up/model");
  await add("Unsloth", model.address, { key: secret });
  const access = await connect();
  const asked = model.keys.length;
  for (const headers of [{}, { authorization: "Bearer wrong" }, { authorization: `Bearer ${secret}` }]) expect((await fetch(`${access.address}/models`, { headers: headers as Record<string, string> })).status).toBe(401);
  for (const path of ["/load", "/files", "/../admin", "/chat/completions/../../admin"]) {
    const { url, headers } = requestTo(access, path);
    expect((await fetch(url, { headers, method: "POST", body: "{}" })).status).toBe(404);
  }
  expect(model.keys).toHaveLength(asked);
  expect(new URL(access.address!).hostname).toBe("127.0.0.1");
});

test("a guest gets no connection, and a developer can neither change the address nor add one", async () => {
  await hub.stop();
  hub = await startTestHub({ plugins: ["model-providers"], access, pluginSecret });
  owner = await hub.connectAdministrator();
  await startPlugin();
  const id = await add("Unsloth", madeUp("made-up/model").address);
  const client = await hub.connect("browser-1");
  await owner.call("client/browser-1:calls.setRole", { role: "role/guest" });
  await expect(connect(client)).rejects.toThrow("needs the access level Change");
  await owner.call("client/browser-1:calls.setRole", { role: "role/developer" });
  await expect(client.patch(id, { config: { address: "http://127.0.0.1:1/v1" } })).rejects.toThrow("needs the access level Change");
  await expect(client.call(`${proxyId}:calls.create`, { name: "Mine", address: "http://127.0.0.1:1/v1" })).rejects.toThrow("needs the access level Administer");
});

test("a model without a model provider is looked for, in order, at those that are used without being chosen", async () => {
  const [cloud, first, second] = [madeUp("shared/model"), madeUp("other/model"), madeUp("shared/model")];
  await add("Cloud", cloud.address);
  await add("First", first.address, { isUsedUnchosen: true });
  await add("Second", second.address, { isUsedUnchosen: true });
  const access = await connect();
  expect(await listModels(access)).toMatchObject([{ id: "first:other/model", isOnlyWhenChosen: false }, { id: "second:shared/model", isOnlyWhenChosen: false }, { id: "cloud:shared/model", isOnlyWhenChosen: true }]);
  expect((await ask(access, "shared/model")).status).toBe(200);
  expect(second.asked).toHaveLength(1);
  const { status, text } = await ask(access, "unknown/model");
  expect(status).toBe(404);
  expect(messageIn(text)).toContain("unknown/model");
  expect(cloud.asked).toHaveLength(0);
});

test("the order can be changed, and is there after a restart", async () => {
  const addresses = [madeUp("a").address, madeUp("b").address];
  const first = await add("First", addresses[0]!, { isUsedUnchosen: true });
  const second = await add("Second", addresses[1]!, { isUsedUnchosen: true });
  await owner.call(`${proxyId}:calls.setOrder`, { order: [second, first] });
  await expect(owner.call(`${proxyId}:calls.setOrder`, { order: [second] })).rejects.toThrow("each model provider once");
  expect((await listModels(await connect())).map(({ id }) => id)).toEqual(["second:b", "first:a"]);
  await started.stop();
  await hub.stop();
  await open();
  await startPlugin();
  const access = await connect();
  await until(async () => (await value(first, "isReachable")) === true && (await value(second, "isReachable")) === true);
  expect((await listModels(access)).map(({ id }) => id)).toEqual(["second:b", "first:a"]);
});

test("one that is turned off is asked for nothing, and says so", async () => {
  const model = madeUp("made-up/model");
  const id = await add("Unsloth", model.address, { isUsedUnchosen: true });
  const access = await connect();
  await owner.patch(id, { config: { isOn: false } });
  await until(async () => (await value(id, "isReachable")) === undefined);
  const before = model.keys.length;
  const { status, text } = await ask(access, "unsloth:made-up/model");
  expect(status).toBe(503);
  expect(messageIn(text)).toBe("The model provider Unsloth is turned off");
  await expect(listModels(access)).rejects.toThrow("Unsloth is turned off");
  expect((await ask(access, "made-up/model")).status).toBe(404);
  expect(model.keys).toHaveLength(before);
});

test("one that does not answer says so, and works when it does", async () => {
  const model = startMadeUpModel();
  await model.stop();
  const id = await add("Unsloth", model.address, { isUsedUnchosen: true });
  expect(await value(id, "isReachable")).toBe(false);
  expect((await problems(id))[0]).toContain("does not answer");
  const access = await connect();
  await expect(listModels(access)).rejects.toThrow("Unsloth does not answer");
  expect(messageIn((await ask(access, "unsloth:made-up/model")).text)).toContain("Unsloth does not answer");
  models.push(startMadeUpModel(undefined, { port: Number(new URL(model.address).port) }));
  // It is asked again when somebody needs its models, without waiting for the next time.
  expect((await listModels(access)).map(({ id }) => id)).toEqual(["unsloth:made-up/model"]);
  expect(await problems(id)).toEqual([]);
});

test("one that does not answer is asked again by itself", async () => {
  await started.stop();
  const f1 = await connectPlugin("model-providers");
  started = await startModelProviders(f1, { lookEvery: 1e8, retryTimes: [2] });
  const model = startMadeUpModel();
  await model.stop();
  const id = await add("Unsloth", model.address);
  models.push(startMadeUpModel(undefined, { port: Number(new URL(model.address).port) }));
  await until(async () => (await value(id, "isReachable")) === true);
});

test("what a model provider refuses is told in plain words, without the key", async () => {
  const model = madeUp("made-up/model");
  const id = await add("Unsloth", model.address);
  const access = await connect();
  // What Unsloth Studio answers.
  model.answerWith(() => ({ refusal: 400, says: "No model is loaded, and keyless API access cannot load 'made-up/model' by request. Load it in Unsloth Studio, or send an Unsloth API key." }));
  expect(messageIn((await ask(access, "unsloth:made-up/model")).text)).toMatch(/^The model is not loaded.*Set the key of the model provider, or load the model yourself/);
  await owner.patch(id, { config: { key: secret } });
  await owner.call(`${id}:calls.look`);
  model.answerWith(() => ({ refusal: 401, says: `Bad key ${secret}` }));
  const { status, text } = await ask(access, "unsloth:made-up/model");
  // Not 401, which is what the proxy says about the temporary key.
  expect(status).toBe(502);
  expect(messageIn(text)).toContain("Unsloth refused the key");
  expect(text).not.toContain(secret);
  model.answerWith(() => ({ refusal: 500, says: "Not enough memory" }));
  expect(await ask(access, "unsloth:made-up/model")).toMatchObject({ status: 500, text: expect.stringContaining("Not enough memory") });
});

test("an address that cannot be used is told about, and a name can be used once", async () => {
  await expect(add("Wrong", "not an address")).rejects.toThrow("begins with http");
  const id = await add("Unsloth", madeUp("a").address);
  await expect(add("unsloth", madeUp("b").address)).rejects.toThrow("already");
  await owner.patch(id, { config: { address: "ftp://somewhere" } });
  await until(async () => (await problems(id)).some((text) => text.includes("begins with http")));
  await owner.call(`${id}:calls.rename`, { name: "Workshop" });
  expect(((await owner.get(id)) as LiveObject).name).toBe("Workshop");
});

test("one that is removed is gone with its key, and a new one with the same name has none", async () => {
  const model = madeUp("made-up/model");
  const id = await add("Unsloth", model.address, { key: secret });
  await owner.call(`${id}:calls.remove`);
  await expect(owner.get(id)).rejects.toThrow();
  await expect(listModels(await connect())).rejects.toThrow("There is no model provider yet");
  await add("Unsloth", model.address);
  expect(model.keys.at(-1)).toBeNull();
});

test("whoever uses models gets a new connection when the plugin has started again, and the old one is refused", async () => {
  await add("Unsloth", madeUp("made-up/model").address);
  const client = await connectPlugin("simple-harness");
  const given: ModelAccess[] = [];
  followModelAccess(client, { onChange: (now) => void given.push(now) });
  await until(() => given.at(-1)?.address !== undefined);
  const before = given.at(-1)!;
  await started.stop();
  (await connectPlugin("model-providers")).close();
  await startPlugin();
  await until(() => given.at(-1)?.address !== undefined && given.at(-1)!.key !== before.key);
  await until(async () => (await listModels(given.at(-1)!).catch(() => [])).length === 1);
  expect((await ask({ ...given.at(-1)!, key: before.key }, "unsloth:made-up/model")).status).toBe(401);
});

test("the same address of two plugins becomes one model provider, once, and another address another one", async () => {
  const [model, other] = [madeUp("a"), madeUp("b")];
  const [harness, pi] = [await connectPlugin("simple-harness"), await connectPlugin("pi")];
  const adopt = (client: Client, address: string, hadKey: boolean) => client.call(`${proxyId}:calls.adopt`, { address, hadKey });
  await adopt(harness, model.address.replace("127.0.0.1", "localhost"), true);
  await adopt(pi, `${model.address}/`, false);
  const ids = Object.keys(await owner.get({ type: "model-provider@1" }));
  expect(ids).toHaveLength(1);
  const config = ((await owner.get(ids[0]!)) as LiveObject).config!;
  expect(config).toMatchObject({ address: model.address, isUsedUnchosen: true });
  expect((await problems(ids[0]!)).join()).toContain("The key was not moved");
  await owner.patch(ids[0]!, { config: { key: secret } });
  await until(async () => !(await problems(ids[0]!)).join().includes("The key was not moved"));
  // It is not made again when somebody has removed it.
  await owner.call(`${ids[0]}:calls.remove`);
  await adopt(harness, model.address, true);
  expect(Object.keys(await owner.get({ type: "model-provider@1" }))).toHaveLength(0);
  await started.stop();
  await hub.stop();
  await rm(`${folder}/core.db`, { force: true });
  await open();
  await startPlugin();
  await adopt(await connectPlugin("simple-harness"), model.address, false);
  await adopt(await connectPlugin("pi"), other.address, false);
  expect(Object.keys(await owner.get({ type: "model-provider@1" }))).toHaveLength(2);
});

test("localhost becomes one address, since Bun would otherwise try two, and cut the one that it does not need", () => {
  expect(oneAddress("http://localhost:8888/v1")).toBe("http://127.0.0.1:8888/v1");
  expect(oneAddress("https://LOCALHOST/v1/")).toBe("https://127.0.0.1/v1");
  for (const other of ["http://127.0.0.1:1234/v1", "http://[::1]:1234/v1", "http://localhost.example.com/v1", "http://models.example.com/localhost/v1"]) expect(oneAddress(other)).toBe(other);
});
