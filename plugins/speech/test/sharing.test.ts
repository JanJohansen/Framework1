import { afterEach, expect, test } from "bun:test";
import { serverAddress } from "../src/plugin-server/sharing.ts";
import { soundOf, startTestSpeech, textIn, until, type RunningSpeech } from "./running-speech.ts";

// One computer has the models and the voices, and another one uses them.
let running: RunningSpeech[] = [];
afterEach(async () => {
  for (const each of running.splice(0)) await each.stop();
});
const key = "a long key that nobody can guess";
async function startComputer(options?: Parameters<typeof startTestSpeech>[0]) {
  const speech = await startTestSpeech(options);
  running.push(speech);
  return speech;
}
/** A port that nothing uses now. */
function freePort() {
  const server = Bun.serve({ port: 0, fetch: () => new Response() });
  const { port } = server;
  void server.stop(true);
  return port!;
}
async function share(speech: RunningSpeech, port: number) {
  await speech.hub.configure("speech/settings", { key, sharePort: port });
  await until(() => speech.sharedPort() !== undefined);
}
const use = (speech: RunningSpeech, port: number, given = key) => speech.hub.configure("speech/settings", { key: given, otherAddress: `127.0.0.1:${port}` });
async function makeVoice(speech: RunningSpeech, name: string) {
  const recording = await speech.call("speech/studio:calls.record");
  await speech.send(recording, soundOf("I speak like this. ", 4));
  await speech.call("speech/studio:calls.prepare", { recording });
  return speech.call("speech/studio:calls.saveVoice", { recording, name, text: `I am ${name}`, language: "en", usesCleaned: false });
}
const speak = async (speech: RunningSpeech, given: object) => textIn(await speech.receive(await speech.call("speech/studio:calls.speak", { model: "voxcpm", text: "Hi", ...given })));
const failure = (promise: Promise<unknown>) => promise.then(() => "nothing", (error: Error) => error.message);

test("another computer uses the models and the voices, and follows what changes", async () => {
  const [pc, home] = [await startComputer(), await startComputer({ installed: [] })];
  const port = freePort();
  const voice = await makeVoice(pc, "Anna");
  await share(pc, port);
  await use(home, port);
  await home.untilIs("speech/voxcpm", "state", "elsewhere");
  expect(await home.value("speech/omnivoice", "state")).toBe("not-installed");
  await until(async () => (await failure(home.object("speech/elsewhere/voice/anna"))) === "nothing");
  expect(await home.object("speech/elsewhere/voice/anna")).toMatchObject({ name: "Anna", outputs: { isElsewhere: { value: true } } });
  expect(await speak(home, { voice: "speech/elsewhere/voice/anna", style: "calm" })).toBe("(calm)<I am Anna>Hi");
  const recording = await home.call("speech/studio:calls.listen");
  await home.send(recording, soundOf("Turn off the lamp"));
  expect(await home.call("speech/studio:calls.hear", { recording })).toMatchObject({ text: "Turn off the lamp" });
  await pc.call(`${voice}:calls.change`, { name: "Anne" });
  await until(async () => (await home.object("speech/elsewhere/voice/anna").catch(() => undefined))?.name === "Anne");
  await pc.call(`${voice}:calls.remove`);
  await until(async () => (await failure(home.object("speech/elsewhere/voice/anna"))) !== "nothing");
  expect(await failure(home.call("speech/studio:calls.record"))).toContain("belong to the computer with the models");
});

test("another computer gets the normalized recording of a voice, also when that is turned on later", async () => {
  const [pc, home] = [await startComputer(), await startComputer({ installed: [] })];
  const port = freePort();
  const voice = await makeVoice(pc, "Anna");
  await share(pc, port);
  await use(home, port);
  const highest = async (speech: RunningSpeech, given: object) => {
    const sound = await speech.receive(await speech.call("speech/studio:calls.play", { cleaned: false, ...given }));
    return new Int16Array(sound.slice().buffer).reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  };
  const copied = () => highest(home, { voice: "speech/elsewhere/voice/anna" }).catch(() => 0);
  const original = await highest(pc, { voice });
  await until(async () => (await copied()) === original);
  const louder = await highest(pc, { voice, normalized: true });
  expect(louder).toBeGreaterThan(original);
  await pc.call(`${voice}:calls.change`, { isNormalized: true });
  await until(async () => (await copied()) === louder);
});

test("when the other computer is off, what is installed here is used with its voices, and it is told", async () => {
  const [pc, home] = [await startComputer(), await startComputer({ installed: ["pocket-tts-int8"] })];
  const port = freePort();
  await makeVoice(pc, "Anna");
  await share(pc, port);
  await use(home, port);
  await until(async () => (await failure(home.object("speech/elsewhere/voice/anna"))) === "nothing");
  await pc.hub.configure("speech/settings", { key: null } as never);
  await until(() => pc.sharedPort() === undefined);
  const problem = async () => (((await home.value("plugin/speech", "error")) as string[] | undefined) ?? [])[0] ?? "";
  await until(async () => (await problem()).includes("cannot be reached"));
  expect(await home.value("speech/voxcpm", "state")).toBe("not-installed");
  expect(await home.call("speech/studio:calls.speak", { model: "voxcpm", text: "Hi" })).toMatchObject({ model: "pocket-tts-int8", fallbackReason: expect.stringContaining("VoxCPM2 is not installed") });
  expect(await speak(home, { model: "pocket-tts-int8", voice: "speech/elsewhere/voice/anna" })).toBe("<I am Anna>Hi");
  await share(pc, port);
  await home.untilIs("speech/voxcpm", "state", "elsewhere");
  await until(async () => (await problem()) === "");
});

test("a wrong key is refused and told, and nothing is open without a key", async () => {
  const [pc, home] = [await startComputer(), await startComputer({ installed: [] })];
  const port = freePort();
  expect(pc.sharedPort()).toBeUndefined();
  await share(pc, port);
  for (const path of ["/state", "/recording?voice=x", "/speak"]) expect((await fetch(`http://127.0.0.1:${port}${path}`, { headers: { authorization: "Bearer wrong" } })).status).toBe(401);
  await use(home, port, "another key that is long enough");
  await until(async () => JSON.stringify(await home.value("plugin/speech", "error"))?.includes("the key is wrong"));
  expect(await home.value("speech/voxcpm", "state")).toBe("not-installed");
});

test("any key works, also a short one and one with letters that HTTP does not know", async () => {
  const [pc, home] = [await startComputer(), await startComputer({ installed: [] })];
  for (const given of ["1", "blåbærgrød 100 % 🫐"]) {
    const port = freePort();
    await pc.hub.configure("speech/settings", { key: given, sharePort: port });
    await until(() => pc.sharedPort() === port);
    await use(home, port, given);
    await home.untilIs("speech/voxcpm", "state", "elsewhere");
  }
});

test("why the other computer cannot be reached is told", async () => {
  const home = await startComputer({ installed: [] });
  const port = freePort();
  await use(home, port);
  const problem = async () => String(await home.value("plugin/speech", "error"));
  await until(async () => (await problem()).includes("cannot be reached"));
  expect(await problem()).toContain(`127.0.0.1:${port}`);
  expect(await problem()).toContain("Nothing answers on that port");
});

test("the address of the other computer can be written without its port, and as a link", () => {
  expect(serverAddress("192.168.1.20")).toBe("192.168.1.20:4310");
  expect(serverAddress(" http://192.168.1.20:5000/ ")).toBe("192.168.1.20:5000");
  expect(serverAddress("office.local")).toBe("office.local:4310");
});

test("the state of a model on the other computer is the real one, and it is loaded there", async () => {
  const [pc, home] = [await startComputer(), await startComputer({ installed: [] })];
  const port = freePort();
  const voice = (await home.call("speech/studio:calls.makeTextToSpeech", { name: "Kitchen" })) as string;
  await home.browser.patch(voice, { inputs: { model: { value: "voxcpm" } } });
  await home.untilIs(voice, "modelState", "not-installed");
  await share(pc, port);
  await use(home, port);
  await home.untilIs(voice, "modelState", "installed");
  await home.call(`${voice}:calls.loadModel`);
  await home.untilIs(voice, "modelState", "ready");
  expect(await pc.value("speech/voxcpm", "state")).toBe("ready");
  await pc.call("speech/voxcpm:calls.unload");
  await home.untilIs(voice, "modelState", "installed");
  await pc.hub.configure("speech/settings", { key: null } as never);
  await home.untilIs(voice, "modelState", "not-installed");
});

test("the state of a model on a computer with an older F1 is not known", async () => {
  const home = await startComputer({ installed: [] });
  const older = Bun.serve({ port: 0, fetch: (request) => (new URL(request.url).searchParams.has("since") ? new Promise<Response>(() => {}) : Response.json({ version: 1, run: "a", models: ["voxcpm"], voices: [] })) });
  try {
    const voice = (await home.call("speech/studio:calls.makeTextToSpeech", { name: "Kitchen" })) as string;
    await home.browser.patch(voice, { inputs: { model: { value: "voxcpm" } } });
    await home.untilIs(voice, "modelState", "not-installed");
    await use(home, older.port!);
    await home.untilIs("speech/voxcpm", "state", "elsewhere");
    await home.untilIs(voice, "modelState", undefined);
  } finally {
    await older.stop(true);
  }
});
