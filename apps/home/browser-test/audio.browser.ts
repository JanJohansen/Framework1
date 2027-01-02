// @plugins audio, dashboard, explorer, flow, speech
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { steadyWav } from "@f1/audio/made-up-wav";
import { madeUpDevices, untilPlayed } from "@f1/audio/made-up-devices";
import { findUnreadable, waitForEntries, type Page } from "@f1/browser-test";
import type { Client } from "@f1/sdk";
import { addReader, startTestHome, type TestHome } from "./home.ts";

// The page Audio, and what a browser plays. The tests build on each other, as a user does.
let home: TestHome;
let page: Page;
let administrator: Client;
let browser: string;
const at = (path: string) => `${home.address}/#/audio/${path}`;
const value = async (id: string, output: string) => ((await administrator.get(id)) as any)?.outputs?.[output]?.value;
const untilIs = async (id: string, output: string, wanted: unknown) => {
  while (!Bun.deepEquals(await value(id, output), wanted)) await Bun.sleep(5);
};
/** Samples that are the same all the time, for so many seconds, with one number for each channel. */
const steady = (seconds: number, ...channels: number[]) => new Uint8Array(new Int16Array(seconds * 48000 * channels.length).map((_, place) => channels[place % channels.length]!).buffer);
const send = (address: string, channels: number) => administrator.sendStream(address, [{ audio: "pcm-s16", sampleRate: 48000, channels, complete: true }]);
const volumes = "(window.gains[48000] ?? []).map((gain) => Math.round(gain.value * 100))";
const untilVolumes = (...wanted: number[]) => page.waitUntil(`the volumes ${wanted}`, `JSON.stringify(${volumes}) === "${JSON.stringify(wanted)}"`);

/** Chooses a WAV file with a steady sound, as a user does in the window of the browser. */
const chooseWav = (name: string, seconds: number) =>
  page.evaluate(`(() => {
    const samples = new Int16Array(${seconds} * 48000).fill(8000), header = new DataView(new ArrayBuffer(44));
    const text = (place, letters) => [...letters].forEach((c, i) => header.setUint8(place + i, c.charCodeAt(0)));
    text(0, "RIFF"); header.setUint32(4, 36 + samples.byteLength, true); text(8, "WAVEfmt "); header.setUint32(16, 16, true); header.setUint16(20, 1, true); header.setUint16(22, 1, true);
    header.setUint32(24, 48000, true); header.setUint32(28, 96000, true); header.setUint16(32, 2, true); header.setUint16(34, 16, true); text(36, "data"); header.setUint32(40, samples.byteLength, true);
    const files = new DataTransfer(); files.items.add(new File([header, samples], ${JSON.stringify(name)}, { type: "audio/wav" }));
    const field = document.querySelector("input[type=file]"); field.files = files.files; field.dispatchEvent(new Event("change"));
  })()`);
async function deploy(name: string, nodes: object[], links: [string, string][]): Promise<string> {
  const flow = (await administrator.call("flow/engine:calls.create", { name })) as string;
  const end = (text: string) => ({ node: text.slice(0, text.indexOf(".")), port: text.slice(text.indexOf(".") + 1) });
  const flowGraph = { nodes: nodes.map((node, place) => ({ x: place * 400, y: 0, ...node })), links: links.map(([from, to], place) => ({ id: `l${place}`, from: end(from), to: end(to) })) };
  await administrator.call(`${flow}:calls.saveDraft`, { flowGraph });
  await administrator.call(`${flow}:calls.deploy`, {});
  return flow;
}

/** Loads the page again, so that nothing is played any more. */
async function openAgain() {
  await page.goTo(at("groups"));
  await page.reload();
  await page.waitFor(`article[aria-label="All browsers"] fieldset span`, ", sound");
  // A browser plays nothing before that.
  await page.click("h2", "Speaker groups");
}

beforeAll(async () => {
  home = await startTestHome({ withSpeech: true });
  administrator = await home.connectAdministrator();
  for (const id of ["audio/manager", "speech/studio"]) while ((await administrator.get(`${id}:online` as string).catch(() => false)) !== true) await Bun.sleep(5);
  page = await home.openAsAdministrator();
  await waitForEntries(page, 8);
  await page.prepare(madeUpDevices);
  await openAgain();
  [browser] = Object.keys(await administrator.get({ type: "audio.browser@1" })) as [string];
});
afterAll(() => home.stop());

test("music is played in stereo, an announcement lowers it, and an alarm mutes both", async () => {
  const music = await send(`${browser}:inputs.audio`, 2);
  // Long, since the browser tells the volume only of what is being played.
  for (let half = 0; half < 60; half++) music.send(steady(0.5, 8000, -8000));
  await page.waitUntil("stereo to be played", "window.heard.some(({ channels, samples, last }) => channels === 2 && samples[0] > 0.2 && last < -0.2)");
  await untilVolumes(100, 100, 100);
  const announcement = await send(`${browser}:inputs.announcement`, 1);
  for (let half = 0; half < 40; half++) announcement.send(steady(0.5, 8000));
  await untilVolumes(10, 100, 100);
  // It can be changed for all browsers, also meanwhile.
  await administrator.patch("audio/all-browsers", { inputs: { announcementVolume: { value: 40 } } });
  await untilVolumes(40, 100, 100);
  const alarm = await send(`${browser}:inputs.alarm`, 1);
  alarm.send(steady(0.1, 8000));
  await untilVolumes(0, 0, 100);
  alarm.send(new Uint8Array(), { isEnd: true });
  await untilVolumes(40, 100, 100);
  for (const stream of [alarm, announcement, music]) stream.close();
  await openAgain();
});

test("two announcements wait for each other, from two senders", async () => {
  const [first, second] = await Promise.all([send(`${browser}:inputs.announcement`, 1), send(`${browser}:inputs.announcement`, 1)]);
  await page.evaluate("window.heard = []");
  first.send(steady(0.1, 8000));
  await page.waitUntil("the first to be heard", "window.heard.length > 0");
  second.send(steady(0.1, 16000), { isEnd: true });
  first.send(steady(0.1, 8000), { isEnd: true });
  await page.waitUntil("the second to be heard", "window.heard.some(({ samples }) => samples[0] > 0.4)");
  expect(await page.evaluate("window.heard.map(({ samples }) => Math.round(samples[0] * 100))")).toEqual([24, 24, 49]);
  first.close();
  second.close();
});

test("a speaker group is made with its members", async () => {
  await page.click("button", "New speaker group");
  await page.waitFor(`article[aria-label="Speaker group"]`);
  await page.type(`article[aria-label="Speaker group"] input`, "Upstairs");
  // The name is saved when the field is left.
  await page.click("h2", "Speaker groups");
  await page.waitFor(`article[aria-label="Upstairs"]`);
  await page.click(`article[aria-label="Upstairs"] label`, ", sound");
  while (((await value("audio/speaker-group/speaker-group", "_members")) as { id: string }[])[0]?.id !== browser) await Bun.sleep(5);
  expect(await page.evaluate("location.hash")).toBe("#/audio/groups");
});

test("a siren is uploaded and chosen, and a notification of the level alarm plays it in all browsers", async () => {
  await page.click("[role=tab]", "Players and files");
  await chooseWav("Siren.wav", 1);
  await page.waitFor(`li[aria-label="Siren"]`, "1 s");
  await page.click("button", "New player");
  await page.waitFor(`article[aria-label="Player"]`);
  await page.choose(`article[aria-label="Player"] select[aria-label="Source"]`, "Siren");
  await untilIs("audio/player/player", "source", "sounds/Siren.wav");
  // Either a file or a URL.
  await page.choose(`article[aria-label="Player"] select[aria-label="Source, file or URL"]`, "URL");
  await page.waitFor(`article[aria-label="Player"] input[aria-label="Source"]`);
  await page.waitUntilGone(`article[aria-label="Player"] select[aria-label="Source"]`);
  expect(await value("audio/player/player", "source")).toBe("sounds/Siren.wav");
  await page.choose(`article[aria-label="Player"] select[aria-label="Source, file or URL"]`, "File");
  await page.waitFor(`article[aria-label="Player"] select[aria-label="Source"]`);
  // It is linked to nothing, and is heard here anyway.
  await page.evaluate("window.heard = []");
  await page.click("button", "Listen in this browser");
  await page.waitUntil("the siren to be heard", "window.heard.some(({ samples }) => samples[0] > 0.2)");
  await page.waitFor("button", "Listen in this browser");
  expect(await value("audio/player/player", "isPlaying")).toBe(false);

  await deploy("Siren", [{ id: "told", type: "flow.notifications@1", settings: {} }, { id: "siren", object: "audio/player/player" }, { id: "all", object: "audio/all-browsers" }], [["told.outputs.alarmArrived", "siren.calls.play"], ["siren.outputs.audio", "all.inputs.alarm"]]);
  const gate = await deploy("Gate", [{ id: "button", type: "flow.button@2", settings: {} }, { id: "alarm", type: "flow.send-notification@1", settings: { title: "The gate is open", text: "", level: "alarm", to: "everybody" } }], [["button.outputs.clicked", "alarm.calls.send"]]);
  // The flow plays what comes from now on, when its links are open.
  while ((await administrator.get(`${gate}/button:online` as string).catch(() => false)) !== true) await Bun.sleep(5);
  await page.evaluate("window.heard = []");
  // The player gives up when nobody receives the audio for some seconds, and on a slow computer the links open later than that.
  while ((await value("audio/player/player", "isPlaying")) !== true) {
    await administrator.call("audio/player/player:calls.play");
    await Bun.sleep(50);
  }
  await page.waitUntil("the link to work", "window.heard.length > 0");
  await untilIs("audio/player/player", "isPlaying", false);
  await page.evaluate("window.heard = []");
  await administrator.call(`${gate}/button:calls.press`);
  await page.waitUntil("the siren to be heard", "window.heard.some(({ samples }) => samples[0] > 0.2)");
  await untilIs("audio/player/player", "isPlaying", false);
  // Its window covers a corner of the page until it is acknowledged.
  await page.click("button", "Acknowledge");
  await page.waitUntilGone("button", "Acknowledge");
});

test("the music folder is chosen with a folder picker and saved, and a player plays one of its folders", async () => {
  const music = await mkdtemp(join(tmpdir(), "f1-music-"));
  for (const path of ["Jazz/Morning.wav", "Jazz/Evening.wav", "Rock/Loud.wav"]) await Bun.write(join(music, path), steadyWav(0.2));
  const save = '[aria-label="Music"] button[type=submit]';
  const isDisabled = (wanted: boolean) => page.waitUntil(`the button to be ${wanted ? "disabled" : "enabled"}`, `document.querySelector('${save}').disabled === ${wanted}`);
  await page.waitFor('[aria-label="Music"]', "Not chosen");
  await isDisabled(true);
  await page.click('[aria-label="Choose Music folder"]');
  await page.waitFor("dialog[open] li button");
  // Goes there by its path, out of it, and in again.
  await page.type('dialog input[aria-label="Path"]', join(music, "Jazz"));
  await page.press("Enter");
  await page.waitFor("dialog footer", "2 audio files");
  await page.click("dialog button", "Up");
  await page.waitFor("dialog li button", "Rock");
  await page.click("dialog li button", "Jazz");
  await page.waitFor("dialog footer", "2 audio files");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click("dialog button", "Up");
  await page.waitFor("dialog footer", "No audio files");
  await page.click("dialog button", "Choose this folder");
  await page.waitUntilGone("dialog");
  await isDisabled(false);
  await page.click(save);
  await isDisabled(true);
  expect(await administrator.get("audio/settings:config")).toEqual({ musicFolder: music });

  // The lists follow without loading the page again.
  await page.choose('article[aria-label="Player"] select[aria-label="Folder"]', "Music / Jazz");
  await untilIs("audio/player/player", "folder", "music/Jazz/");
  await untilIs("audio/player/player", "source", "");
  await page.waitUntil("only the files in the folder", `JSON.stringify([...document.querySelectorAll('article[aria-label="Player"] select[aria-label="Source"] option')].map(({ text }) => text)) === '["Not chosen","Jazz/Evening","Jazz/Morning"]'`);
  await page.click('article[aria-label="Player"] [role=switch][aria-label="Repeat"]');
  await untilIs("audio/player/player", "isRepeated", true);
  await page.click('article[aria-label="Player"] button', "Next");
  await page.waitFor('article[aria-label="Player"] [role=status]', "Playing Jazz/Evening");
  await page.click('article[aria-label="Player"] button', "Next");
  await page.waitFor('article[aria-label="Player"] [role=status]', "Playing Jazz/Morning");
  await page.click('article[aria-label="Player"] button', "Stop");
  await untilIs("audio/player/player", "playedSource", "");

  // The Explorer has the same choices, since they are in the value type.
  await page.goTo(`${home.address}/#/explorer/audio/player/player`);
  await page.waitFor('.object select[aria-label="Source"] option', "Jazz/Evening");
  expect(await page.evaluate(`document.querySelector('.object select[aria-label="Source"]').innerText`)).not.toContain("Siren");
  for (const [input, value] of [["folder", ""], ["source", "sounds/Siren.wav"], ["isRepeated", false]] as const) {
    await administrator.patch("audio/player/player", { inputs: { [input]: { value } } } as never);
    await untilIs("audio/player/player", input, value);
  }
  await administrator.patch("audio/settings", { config: { musicFolder: null } } as never);
  await rm(music, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

test("one button on a dashboard talks to a flow, and the reply is heard here", async () => {
  const router = (await administrator.call("audio/manager:calls.makeGlobalPushToTalk", { name: "Ask the house" })) as string;
  const [hears, says] = (await Promise.all([administrator.call("speech/studio:calls.makeSpeechToText", { name: "House hears" }), administrator.call("speech/studio:calls.makeTextToSpeech", { name: "Anna" })])) as [string, string];
  await deploy("House", [{ id: "ask", object: router }, { id: "hears", object: hears }, { id: "says", object: says }], [["ask.outputs.microphone", "hears.inputs.audio"], ["hears.outputs.heard", "says.calls.say"], ["says.outputs.audio", "ask.inputs.reply"]]);
  const board = (await administrator.call("dashboard/dashboards:calls.create", { name: "Kitchen", layout: { screen: "computer", cards: [{ key: "ask", type: "object", object: router, x: 0, y: 0, width: 4, height: 3 }] } } as never)) as string;
  const heard: string[] = [];
  administrator.subscribe(`${hears}:outputs.heard`).onEvent(({ data }) => heard.push(data as string));
  await page.goTo(`${home.address}/#/${board}`);
  await page.waitFor("button.hold", "Push to talk");
  await page.evaluate("window.heard = []");
  await page.holdMouse("button.hold");
  await page.waitFor("button.hold", "Talking");
  await page.waitUntil("half a second to be said", "window.recordedSeconds > 0.5");
  expect(await value(router, "device")).toBe(browser);
  await page.letGoOfMouse();
  await page.waitFor("button.hold", "Push to talk");
  while (heard.length === 0) await Bun.sleep(5);
  await untilPlayed(page, "aaaa");
  await page.waitUntil("the microphone to be let go of", "window.microphones === 0");

  // Another browser talks.
  const other = await home.connectAdministrator("other-browser");
  other.announce("sound", { type: ["audio.browser@1"], name: "Phone, sound", outputs: { isTalking: { value: true } }, onStreamOutput: { _routedMicrophone: () => {} } } as never);
  while (!((await value("audio/all-browsers", "_members")) as { id: string }[]).some(({ id }) => id === "other-browser/sound")) await Bun.sleep(5);
  await other.call(`${router}:calls.start`, { device: "other-browser/sound" });
  await page.waitFor("[role=status]", "Phone, sound is talking");
  await page.holdMouse("button.hold");
  await page.waitUntil("the button to be let go of by itself", `document.querySelector("button.hold").innerText.includes("Push to talk")`);
  await page.letGoOfMouse();
  await other.call(`${router}:calls.stop`);
  await page.waitFor("[role=alert]", "Phone, sound is talking");
  other.close();
});

test("the overview draws all of it, lights up what is played, and leads to the flow", async () => {
  await page.goTo(at("overview"));
  const node = (name: string) => `[data-node][aria-label^="${name}, "]`;
  for (const name of ["Player", "All browsers", "House hears", "Anna"]) await page.waitFor(node(name));
  for (const [region, title] of [["server", "F1 server"], ["speech", "Plugin speech"], ["models", "Model process"]] as const) await page.waitFor(`[data-region="${region}"]`, title);
  await page.waitFor(node("Upstairs"), "Nothing is linked to it");
  await page.waitFor(node("VoxCPM2"), "Used by Anna");
  // What is no audio object is a line in the box of what it is linked to.
  await page.waitFor(`${node("Player")} .row`, "Play: Notifications, in the flow Siren");
  const link = `[data-link="flow/siren/l1"]`;
  await page.waitUntil("the link", `document.querySelector('${link}.thick') !== null && document.querySelector('${link}.lit') === null`);
  await administrator.patch("audio/player/player", { inputs: { isRepeated: { value: true } } });
  await untilIs("audio/player/player", "isRepeated", true);
  await administrator.call("audio/player/player:calls.play");
  await page.waitUntil("the link to light up", `document.querySelector('${link}.lit') !== null && document.querySelector('[data-link="audio/all-browsers#${browser}"].lit') !== null`);
  await page.waitFor(node("Player"), "Playing");
  await administrator.call("audio/player/player:calls.stop");
  await page.waitUntil("the link to be dark", `document.querySelector('${link}.lit') === null`);
  // One without a file fails when it is played.
  await administrator.patch("audio/player/player", { inputs: { source: { value: "" } } });
  await untilIs("audio/player/player", "source", "");
  await administrator.call("audio/player/player:calls.play");
  await page.waitFor(`${node("Player")}.wrong .problem`, "Choose an audio file");
  await administrator.patch("audio/player/player", { inputs: { source: { value: "sounds/Siren.wav" }, isRepeated: { value: false } } });

  // What is seen is in the address.
  await page.click(`[aria-label="Zoom in"]`);
  await page.waitUntil("the address to follow", `location.hash.startsWith("#/audio/overview:seen=")`);
  const [hash, zoom] = await page.evaluate(`[location.hash, document.querySelector(".percent").innerText]`);
  await page.reload();
  await page.waitUntil("the same view", `document.querySelector(".percent")?.innerText === ${JSON.stringify(zoom)}`);
  expect(await page.evaluate("location.hash")).toBe(hash);
  await page.click(`[aria-label="Show all"]`);
  await page.click(`${node("Player")} button`);
  await page.waitUntil("the flow to open", `location.hash.startsWith("#/flow/siren:selected=l")`);
});

test("the parts are found in the flow editor", async () => {
  const flow = (await administrator.call("flow/engine:calls.create", { name: "Everything" })) as string;
  await page.goTo(`${home.address}/#/${flow}`);
  await page.click(".left-panel [role=tab]", "Blocks");
  const entry = '.left-panel section[aria-label="Audio"] .entry';
  for (const [block, name] of [["All browsers", "All browsers"], ["Speaker group", "Speaker group"], ["Global push to talk", "Push to talk"], ["Player", "Player 2"]] as const) {
    await page.click(entry, block);
    await page.waitFor(`[data-node][aria-label="${name}"]`);
  }
  // The file is chosen by its name beside the flow.
  await page.waitFor('.details select[aria-label="Source"] option', "Siren");
  await page.choose('.details select[aria-label="Source"]', "Siren");
  await untilIs("audio/player/player-2", "source", "sounds/Siren.wav");
});

test("a page without HTTPS only plays, and has no use for the locks of the browser", async () => {
  const visitor = await home.openPage();
  await visitor.prepare(`
    Object.defineProperty(window, "isSecureContext", { value: false });
    delete Navigator.prototype.locks; delete Navigator.prototype.mediaDevices; delete Crypto.prototype.randomUUID; delete Crypto.prototype.subtle;${madeUpDevices}`);
  await visitor.reload();
  await visitor.waitFor("h1", "Waiting for approval");
  const name = await visitor.evaluate(`localStorage.getItem("f1.name")`);
  await administrator.call(`client/${name}:calls.approve`, { role: "role/developer" });
  await waitForEntries(visitor, 8);
  await visitor.goTo(at("browser"));
  await visitor.waitFor("[role=alert]", "This browser only plays");
  await visitor.waitUntilGone("button.hold");
  await visitor.click("h2");
  while ((await administrator.get(`${name}/sound:online` as string).catch(() => false)) !== true) await Bun.sleep(5);
  expect(await value(`${name}/sound`, "isTalking")).toBeUndefined();
  (await send(`${name}/sound:inputs.announcement`, 1)).send(steady(0.1, 8000), { isEnd: true });
  await visitor.waitUntil("it to be played", "window.heard.length > 0");
  // Somebody who may only read changes nothing.
  await administrator.call(`client/${name}:calls.setRole`, { role: await addReader(administrator, "audio") });
  await visitor.goTo(at("players"));
  await visitor.waitFor(`li[aria-label="Siren"]`);
  for (const text of ["New player", "Upload a file"]) await visitor.waitUntilGone("button, label", text);
  expect(await findUnreadable(visitor)).toEqual([]);
});
