// @plugins audio, orchestrator, simple-harness, speech
import { afterAll, beforeAll, expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { fullCardFile } from "@f1/speech/with-made-up-models";
import { waitForEntries, type Page } from "@f1/browser-test";
import type { Client, LiveObject } from "@f1/sdk";
import { madeUpDevices, untilPlayed } from "@f1/audio/made-up-devices";
import { makeAgent, startTestAgents, type TestAgents } from "./agents.ts";

// Somebody talks to an agent and hears the answer, with made-up models. The tests build on each other.
let app: TestAgents;
let page: Page;
let client: Client;
const field = "main .agent form textarea";
const readAloud = `[role=switch][aria-label="Read aloud"]`;
const send = async (text: string) => {
  await page.type(field, text);
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .message.agent", `I heard: ${text}`);
};

beforeAll(async () => {
  app = await startTestAgents({ withSpeech: true });
  client = await app.connectAdministrator("office");
  while ((await client.get("speech/studio:online" as string).catch(() => false)) !== true) await Bun.sleep(5);
  app.model.answerWith(({ last }) => ({ says: `I heard: ${last}` }));
  const agent = await makeAgent(client, { folder: app.folder });
  page = await app.openAsAdministrator();
  await waitForEntries(page, 7);
  await page.prepare(madeUpDevices);
  await page.goTo(`${app.address}/#/orchestrator/agents/${agent}`);
  await page.reload();
  await page.waitFor("main .agent .status", "Free");
});
afterAll(() => app?.stop());

test("what is said while the button is held is written in the field, and is not sent", async () => {
  await page.waitFor("button.hold", "Push to talk");
  await page.holdMouse("button.hold");
  await page.waitFor("button.hold", "Talking");
  await page.waitUntil("the button to glow", `Number(document.querySelector("button.hold").style.getPropertyValue("--loudness")) > 0.2`);
  await page.waitUntil("half a second to be said", "window.recordedSeconds > 0.5");
  await page.letGoOfMouse();
  await page.waitUntil("the text", `document.querySelector(${JSON.stringify(field)}).value.includes("aaaa")`);
  expect(await page.evaluate("window.microphones")).toBe(0);
  expect(await page.evaluate(`document.querySelectorAll("main .message").length`)).toBe(0);
});

test("a click is no speech, and says what to do", async () => {
  await page.click("button.hold");
  await page.waitFor(".talk [role=alert]", "Hold the button while you speak");
});

test("answers are read aloud when it is turned on, without those from before, and not after it is turned off", async () => {
  await send("before");
  await page.click(readAloud);
  await page.waitFor(`${readAloud}[aria-checked=true]`);
  await send("dinner");
  await untilPlayed(page, "I heard: dinner");
  await page.click(readAloud);
  await send("after");
  await page.waitFor("main .agent .status", "Free");
  expect(await page.evaluate("window.readHeard()")).toBe("");
});

test("an answer is read aloud while it is still written, and each part once", async () => {
  // A model that always has the same voice, so that the answer can be divided. It is the default for agents, and an earlier version remembered another one in the browser.
  const reader = (await client.call("speech/studio:calls.makeTextToSpeech", { name: "Reader" })) as string;
  await client.patch(reader, { inputs: { model: { value: "pocket-tts-int8" } } });
  await client.patch("speech/settings", { config: { textToSpeech: reader } });
  await page.evaluate(`localStorage.setItem("f1.speech.reading-aloud", JSON.stringify({ isOn: true, model: "omnivoice", language: "da" }))`);
  await page.reload();
  await page.waitFor("main .message.agent", "I heard: after");
  await page.waitFor(`${readAloud}[aria-checked=true]`);
  expect(await page.evaluate(`localStorage.getItem("f1.speech.reading-aloud")`)).toBe('{"isOn":true}');
  // A page is silent until somebody has clicked on it.
  await page.click(field);
  const first = "This is the first sentence, which is heard at once. ";
  const later = Promise.withResolvers<string>();
  app.model.answerWith(() => ({ says: `${first}And`, saysLater: later.promise }));
  await page.type(field, "tell me");
  await page.click("main .agent form button", "Send");
  await untilPlayed(page, first.trim());
  await page.waitFor("main .agent .status", "Working");
  later.resolve(" this is the rest of it, which came afterwards.");
  await untilPlayed(page, "And this is the rest of it, which came afterwards.");
  await page.waitFor("main .agent .status", "Free");
  expect(await page.evaluate("window.readHeard()")).toBe("");
});

test("an agent has a text to speech of its own, which is chosen in its definition", async () => {
  const cheerful = (await client.call("speech/studio:calls.makeTextToSpeech", { name: "Cheerful" })) as string;
  await client.patch(cheerful, { inputs: { model: { value: "voxcpm" } } });
  await client.patch(cheerful, { inputs: { style: { value: "cheerful" } } });
  const [definition] = Object.keys(await client.get({ type: "orchestrator.agent-definition@1" }));
  const agentPage = await page.evaluate("location.hash");
  await page.goTo(`${app.address}/#/orchestrator/configuration/${definition!.split("/")[1]}`);
  await page.choose("select.text-to-speech", "Cheerful");
  await page.click("form button", "Save");
  while (((await client.get(definition!)) as LiveObject).outputs.textToSpeech?.value !== cheerful) await Bun.sleep(5);
  app.model.answerWith(({ last }) => ({ says: `I heard: ${last}` }));
  await page.goTo(`${app.address}/${agentPage}`);
  await send("supper");
  await untilPlayed(page, "(cheerful)I heard: supper");
});

test("when the graphics card is full, another model reads the answer, and the page says which and why", async () => {
  await client.call("speech/voxcpm:calls.unload");
  await writeFile(`${app.folder}/../plugin-files/speech/${fullCardFile}`, "");
  await send("dessert");
  await untilPlayed(page, "I heard: dessert");
  await page.waitFor("main .fallback", "Pocket TTS was used instead. VoxCPM2 needs about 7.5 GB");
});
