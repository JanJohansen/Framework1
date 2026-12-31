import { afterEach, beforeEach, expect, test } from "bun:test";
import { connectBrowser, openLink, startTestAudio, until, type MadeUpBrowser, type RunningAudio } from "./running-audio.ts";

let audio: RunningAudio;
let kitchen: MadeUpBrowser;
let phone: MadeUpBrowser;
let router: string;
beforeEach(async () => {
  audio = await startTestAudio();
  [kitchen, phone] = await Promise.all([connectBrowser(audio.hub, "kitchen"), connectBrowser(audio.hub, "phone")]);
  router = await audio.make("makeGlobalPushToTalk", { name: "Ask the house" });
  // The plugin knows both browsers.
  await until(async () => ((await audio.value("audio/all-browsers", "_members")) as unknown[]).length === 2);
});
afterEach(() => audio.stop());

const start = (browser: MadeUpBrowser, device = browser.id) => browser.f1.call(`${router}:calls.start`, { device });
const say = (browser: MadeUpBrowser, text: string, isEnd = false) => browser.routed.forEach((stream) => stream.send(new TextEncoder().encode(text), { isEnd }));
async function listen(): Promise<{ text: string }> {
  const got = { text: "" };
  (await audio.administrator.receiveStream(`${router}:outputs.microphone`)).onPiece(({ data, isEnd }) => (got.text += new TextDecoder().decode(data) + (isEnd ? "|" : "")));
  return got;
}
const messageOf = (work: Promise<unknown>) => work.then(() => "nothing", ({ message }) => message);

test("what is said in the browser that holds the button is sent on, from the first word", async () => {
  expect(router).toBe("audio/push-to-talk/ask-the-house");
  const got = await listen();
  expect(await audio.value(router, "isActive")).toBe(false);
  await start(kitchen);
  // It receives when the call has been answered, so nothing that is said from now on is lost.
  expect(kitchen.routed[0]!.format).toMatchObject({ router });
  say(kitchen, "What time ");
  await audio.untilIs(router, "isActive", true);
  expect(await audio.value(router, "device")).toBe(kitchen.id);
  say(kitchen, "is it", true);
  await until(() => got.text === "What time is it|");
  await audio.untilIs(router, "isActive", false);
  await start(phone);
  say(phone, "Hello", true);
  await until(() => got.text === "What time is it|Hello|");
  expect(kitchen.routed).toHaveLength(0);
});

test("the reply is an announcement in the browser that talked last, and nowhere else", async () => {
  const reply = await openLink(audio.administrator, `${router}:inputs.reply`);
  for (const [browser, other] of [[phone, kitchen], [kitchen, phone]] as const) {
    await start(browser);
    say(browser, "?", true);
    await audio.untilIs(router, "isActive", false);
    const before = other.heard.announcement;
    reply.play("Seven");
    await audio.untilIs(router, "isReplying", true);
    reply.play("", true);
    await audio.untilIs(router, "isReplying", false);
    await until(() => browser.heard.announcement === "Seven|");
    expect(other.heard.announcement).toBe(before);
  }
  expect(kitchen.heard.audio + kitchen.heard.alarm).toBe("");
});

test("the last browser is remembered after a restart, and a reply that nobody asked for is an error", async () => {
  const early = await openLink(audio.administrator, `${router}:inputs.reply`);
  early.play("Hello", true);
  await until(async () => ((await audio.value(router, "error")) as string[] | undefined)?.[0]?.startsWith("Nobody has talked yet"));
  await start(phone);
  say(phone, "?", true);
  await audio.untilIs(router, "error", []);
  await audio.untilIs(router, "isActive", false);
  await audio.restart();
  await until(async () => ((await audio.value("audio/all-browsers", "_members")) as unknown[]).length === 2);
  (await openLink(audio.administrator, `${router}:inputs.reply`)).play("Seven", true);
  await until(() => phone.heard.announcement === "Seven|");
});

test("whoever presses while another browser talks is told which one it is, and disturbs nothing", async () => {
  const got = await listen();
  await start(kitchen);
  expect(await messageOf(start(phone))).toBe("Kitchen, sound is talking");
  await phone.f1.call(`${router}:calls.stop`);
  say(kitchen, "still here", true);
  await until(() => got.text === "still here|");
});

test("it is free again when the browser that talks disconnects, or stops", async () => {
  const got = await listen();
  await start(kitchen);
  say(kitchen, "and th");
  await until(() => got.text === "and th");
  kitchen.f1.close();
  await audio.untilIs(router, "isActive", false);
  await until(() => got.text === "and th|");
  await start(phone);
  await phone.f1.call(`${router}:calls.stop`);
  await audio.untilIs(router, "isActive", false);
  await start(phone);
});

test("nobody can turn on the microphone of another browser", async () => {
  expect(await messageOf(start(phone, kitchen.id))).toContain("its own microphone");
  expect(await messageOf(audio.administrator.call(`${router}:calls.start`, { device: kitchen.id }))).toContain("its own microphone");
  expect(kitchen.routed).toHaveLength(0);
});
