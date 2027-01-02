import { tmpdir } from "node:os";
import { join } from "node:path";
import { madeUpDevices } from "../../plugins/audio/test/made-up-devices.ts";
import { steadyWav } from "../../plugins/audio/test/made-up-wav.ts";
import { waitForEntries } from "../../framework/browser-test/src/index.ts";
import { startTestHome } from "../../apps/home/browser-test/home.ts";
import type { PictureTools } from "../pictures.ts";

/** A made-up music folder. */
const music = join(tmpdir(), "f1-pictures-music");

export const startApp = () => startTestHome({ withSpeech: true });

/** The page Audio with the two flows of the design, all its parts, the button on a dashboard, and the same on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const call = (address: string, given: object = {}) => owner.call(address as never, given as never) as Promise<any>;
  for (const id of ["audio/manager", "speech/studio", "flow/engine", "dashboard/dashboards"]) while ((await owner.get(`${id}:online` as string).catch(() => false)) !== true) await Bun.sleep(5);
  for (const path of ["Jazz/Evening.wav", "Jazz/Late/Night.wav", "Rock/Loud.wav"]) await Bun.write(join(music, path), steadyWav(60));
  const names = ["kitchen-tablet", "phone"];
  for (const name of names) {
    const client = await home.connectAdministrator(name);
    client.announce("sound", { type: ["audio.browser@1"], name: name === "phone" ? "Phone, sound" : "Kitchen tablet, sound", outputs: { isTalking: { value: false } }, onStreamInput: { audio: () => {}, announcement: () => {}, alarm: () => {} }, onStreamOutput: { _routedMicrophone: () => {}, microphone: () => {} } } as never);
  }
  while (((await owner.get("audio/all-browsers:outputs._members.value" as string)) as unknown[]).length < 3) await Bun.sleep(5);
  async function upload(fileName: string, seconds: number) {
    const content = steadyWav(seconds);
    const id = await call("audio/manager:calls.upload", { fileName, bytes: content.length });
    const stream = await owner.sendStream("audio/manager:inputs.upload" as never, [{ upload: id, complete: true }] as never);
    stream.send(content, { isEnd: true });
    return call("audio/manager:calls.saveFile", { upload: id });
  }
  const siren = await upload("Siren.wav", 3);
  await upload("Doorbell.wav", 1.4);
  await call("audio/manager:calls.makeSpeakerGroup", { name: "Upstairs", members: ["phone/sound"] });
  const router = await call("audio/manager:calls.makeGlobalPushToTalk", { name: "Ask the house" });
  const player = await call("audio/manager:calls.makePlayer", { name: "Siren" });
  const radio = await call("audio/manager:calls.makePlayer", { name: "Radio" });
  await owner.patch(player, { inputs: { source: { value: siren }, isRepeated: { value: true } } } as never);
  await owner.patch(radio, { inputs: { source: { value: "https://radio.example/stream.mp3" } } } as never);
  const hears = await call("speech/studio:calls.makeSpeechToText", { name: "House hears" });
  const anna = await call("speech/studio:calls.makeTextToSpeech", { name: "Anna" });
  const announces = await call("speech/studio:calls.makeTextToSpeech", { name: "Announcements" });
  async function deploy(name: string, nodes: object[], links: [string, string][]) {
    const flow = await call("flow/engine:calls.create", { name });
    const end = (text: string) => ({ node: text.slice(0, text.indexOf(".")), port: text.slice(text.indexOf(".") + 1) });
    const flowGraph = { nodes: nodes.map((node, place) => ({ x: (place % 3) * 340, y: Math.floor(place / 3) * 300, ...node })), links: links.map(([from, to], place) => ({ id: `l${place}`, from: end(from), to: end(to) })) };
    await call(`${flow}:calls.saveDraft`, { flowGraph });
    await call(`${flow}:calls.deploy`);
    return flow as string;
  }
  const house = await deploy("Ask the house", [{ id: "ask", object: router }, { id: "hears", object: hears }, { id: "says", object: anna }, { id: "log", type: "flow.log@1", settings: {} }], [["ask.outputs.microphone", "hears.inputs.audio"], ["hears.outputs.heard", "says.calls.say"], ["says.outputs.audio", "ask.inputs.reply"], ["hears.outputs.heard", "log.calls.write"]]);
  await deploy("Alarms", [{ id: "told", type: "flow.notifications@1", settings: {} }, { id: "siren", object: player }, { id: "all", object: "audio/all-browsers" }, { id: "says", object: announces }], [["told.outputs.alarmArrived", "siren.calls.play"], ["siren.outputs.audio", "all.inputs.alarm"], ["told.outputs.warningArrived", "says.calls.say"], ["says.outputs.audio", "all.inputs.announcement"]]);
  const board = await call("dashboard/dashboards:calls.create", { name: "Kitchen", layout: { screen: "computer", cards: [{ key: "ask", type: "object", object: router, x: 0, y: 0, width: 4, height: 3 }, { key: "all", type: "object", object: "audio/all-browsers", x: 4, y: 0, width: 4, height: 6 }, { key: "siren", type: "object", object: player, x: 8, y: 0, width: 4, height: 8 }] } });

  await waitForEntries(page, 8);
  await page.prepare(madeUpDevices);
  const address = (path: string) => `${home.address}/#/audio/${path}`;
  await page.goTo(address("groups"));
  await page.reload();
  const shown: [string, string][] = [["overview", ".audio-node"], ["groups", "article"], ["players", "article"], ["push-to-talk", "article"], ["browser", "section"]];
  const takeAll = async (suffix: string) => {
    for (const [path, selector] of shown) {
      await page.goTo(address(path));
      await page.waitFor(selector);
      await page.standStill();
      await takePicture(`audio-${path}${suffix}`);
    }
    await page.goTo(`${home.address}/#/${board}`);
    await page.waitFor("button.hold");
    await page.standStill();
    await takePicture(`audio-dashboard${suffix}`);
  };
  await page.resize(1400, 900);
  await page.goTo(address("players"));
  await page.waitFor("article");
  await page.click('[aria-label="Choose Music folder"]');
  await page.type('dialog input[aria-label="Path"]', music);
  await page.press("Enter");
  await page.waitFor("dialog li button", "Rock");
  await page.standStill();
  await takePicture("audio-folder-picker");
  await page.click("dialog button", "Choose this folder");
  await page.click("button", "Save configuration");
  while ((await owner.get("audio/manager:outputs._musicFolder.value" as string)) === "") await Bun.sleep(5);
  const jazz = await call("audio/manager:calls.makePlayer", { name: "Jazz" });
  for (const [input, value] of [["folder", "music/Jazz/"], ["hasAutoplay", true]] as const) await owner.patch(jazz, { inputs: { [input]: { value } } } as never);
  await owner.receiveStream(`${jazz}:outputs.audio` as never);
  await call(`${jazz}:calls.play`);
  await takeAll("");
  await page.holdMouse("button.hold");
  await page.waitFor("button.hold", "Talking");
  await takePicture("audio-talking");
  await page.letGoOfMouse();
  await page.goTo(`${home.address}/#/${house}`);
  await page.waitFor("[data-node] button.hold");
  await page.click(".left-panel [role=tab]", "Blocks");
  for (const block of ["Player", "Speaker group"]) await page.click('.left-panel section[aria-label="Audio"] .entry', block);
  await page.waitFor(".details fieldset");
  await page.standStill();
  await takePicture("audio-in-a-flow");
  // The button of the hidden panel lights up when something else is selected.
  await page.click("button", "Hide the right panel");
  await page.click('[data-node][aria-label="House hears"]', "House hears");
  await page.waitUntil("the button to light up", `document.querySelector("button[aria-label='Show the right panel']").classList.value.includes("lit")`);
  await takePicture("audio-panel-button");
  await page.click("button", "Show the right panel");
  await page.goTo(`${home.address}/#/explorer/${player}`);
  await page.waitFor("h2", "Siren");
  await page.standStill();
  await takePicture("audio-player-in-the-explorer");
  await page.resize(390, 800);
  await page.reload();
  await takeAll("-phone");
}
