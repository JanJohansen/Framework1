import { madeUpDevices } from "../../plugins/audio/test/made-up-devices.ts";
import { writeFile } from "node:fs/promises";
import { fullCardFile } from "../../plugins/speech/test/with-made-up-models.ts";
import { waitForEntries } from "../../framework/browser-test/src/index.ts";
import { startTestHome } from "../../apps/home/browser-test/home.ts";
import type { PictureTools } from "../pictures.ts";

export const startApp = () => startTestHome({ withSpeech: true });

/** The page Speech with some voices and snippets, all its parts, and the same on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const call = (what: string, given: object) => owner.call(`speech/${what}`, given as Record<string, unknown>) as Promise<any>;
  async function makeVoice(name: string, text: string, language: string) {
    const recording = await call("studio:calls.record", {});
    const stream = await owner.sendStream("speech/studio:inputs.recording", [{ audio: "pcm-s16", sampleRate: 24000, channels: 1, complete: true, recording }]);
    stream.send(new Uint8Array(24000 * 2 * 12), { isEnd: true });
    await call("studio:calls.prepare", { recording });
    return call("studio:calls.saveVoice", { recording, name, text, language, usesCleaned: true }) as Promise<string>;
  }
  while ((await owner.get("speech/studio:online" as string).catch(() => false)) !== true) await Bun.sleep(5);
  const anna = await makeVoice("Anna, calm", "This morning I walked along the harbour with a cup of coffee, and watched the fishing boats come home.", "en");
  await makeVoice("Radio voice", "Good evening, and welcome to the news at nine.", "en");
  await makeVoice("Søren", "I morges gik jeg en tur langs havnen med en kop kaffe.", "da");
  await call("studio:calls.makeSnippet", { name: "Dinner", text: "Dinner is ready. Come and eat!", model: "voxcpm", voice: anna, style: "cheerful", language: "en" });
  await call("studio:calls.makeSnippet", { name: "Vaskemaskinen", text: "Vaskemaskinen er færdig.", model: "omnivoice", language: "da" });
  const speaking = await call("studio:calls.makeTextToSpeech", { name: "Kitchen voice" });
  await owner.call(`${speaking}:calls.say`, { text: "Nobody hears this" });
  // The graphics card is full for this one, so that another model is used.
  const fallback = await call("studio:calls.makeTextToSpeech", { name: "Hall voice" });
  await writeFile(`${home.dataFolder}/plugin-files/speech/${fullCardFile}`, "");
  await owner.call(`${fallback}:calls.loadModel`);
  await call("studio:calls.makeSpeechToText", { name: "Kitchen hears" });

  const address = (path: string) => `${home.address}/#/speech/${path}`;
  await waitForEntries(page, 8);
  await page.prepare(madeUpDevices);
  await page.goTo(address("models"));
  await page.reload();
  const shown: [string, string, string][] = [["models", "article", "speech-models"], ["voices:open=voice/anna-calm", "h2", "speech-voice"], ["voices:new", "blockquote", "speech-new-voice"], ["snippets:open=snippet/dinner", "textarea", "speech-snippet"], ["flows", "article", "speech-flows"]];
  const takeAll = async (suffix: string) => {
    for (const [path, selector, name] of shown) {
      await page.goTo(address(path));
      await page.waitFor(selector);
      await page.standStill();
      await takePicture(`${name}${suffix}`);
    }
  };
  await page.resize(1400, 900);
  await takeAll("");
  await page.goTo(address("models"));
  await page.waitFor('[aria-label="Speech to text models"] li');
  await page.evaluate(`document.querySelector('[aria-label="Settings"]').scrollIntoView()`);
  await page.standStill();
  await takePicture("speech-settings");
  const [browser] = Object.keys(await owner.get({ type: "audio.browser@1" }));
  owner.announce("microphone-to-text", { type: ["link@1"], from: `${browser}:outputs.microphone`, to: "speech/speech-to-text/kitchen-hears:inputs.audio" });
  await page.click(`button[aria-label="Push to talk"]`);
  await page.standStill();
  await takePicture("speech-tool");
  await page.press("Escape");
  const flow = await owner.call("flow/engine:calls.create", { name: "Dinner" });
  await page.goTo(`${home.address}/#/${flow}`);
  await page.click(".left-panel [role=tab]", "Blocks");
  for (const block of ["Speech to text", "This browser", "Text to speech"]) await page.click('.left-panel section[aria-label="Audio"] .entry', block);
  await page.waitFor(".details select.voice");
  await page.standStill();
  await takePicture("speech-in-a-flow");
  await page.goTo(address("voices:new"));
  await page.click("button", "Record");
  await page.waitFor("[role=status]", "Recording, 3 of 30 s");
  await takePicture("speech-recording");
  await page.click("button", "Finish");
  await page.waitFor("button", "Save voice");
  await takePicture("speech-correcting");
  await page.click("button", "Record again");
  await page.resize(390, 800);
  await page.reload();
  await takeAll("-phone");
}
