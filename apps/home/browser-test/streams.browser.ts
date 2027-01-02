// @plugins explorer, flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { OutgoingStream } from "@f1/sdk";
import { port, startFlowHome, type FlowHome } from "./flow-home.ts";

// A microphone is linked to a speaker in a flow, and the sound arrives. The tests build on each other, as a user does.
let flows: FlowHome;
/** What the speaker has got. */
const heard: number[] = [];
/** The streams that the microphone sends to now. */
const recordings = new Set<OutgoingStream>();

const sound = (...formats: object[]) => ({ portType: "stream", valueType: { type: "audio@1", formats } });
const plain = { audio: "pcm-s16", sampleRate: 16000, channels: 1 };

beforeAll(async () => {
  flows = await startFlowHome();
  const microphone = (id: string, name: string) =>
    flows.wall.announce(id, {
      type: ["recorder@1"],
      name,
      definition: { outputs: { sound: { ...sound(plain), name: "Sound" } } },
      onStreamOutput: {
        sound(stream: OutgoingStream) {
          recordings.add(stream);
          stream.onClosed(() => recordings.delete(stream));
        },
      },
    } as never);
  microphone("microphone", "Microphone");
  microphone("baby-phone", "Baby phone");
  flows.wall.announce("speaker", {
    type: ["speaker@1"],
    name: "Speaker",
    definition: { inputs: { sound: { ...sound({ audio: "pcm-s16" }), name: "Sound" }, music: { ...sound({ audio: "mp3" }), name: "Music" }, volume: { portType: "state", valueType: "number@1", name: "Volume" } } },
    onInput: { volume() {} },
    onStreamInput: { sound: (stream: { onPiece(listener: (piece: { data: Uint8Array }) => void): void }) => stream.onPiece(({ data }) => heard.push(...data)), music() {} },
  } as never);
});

afterAll(async () => {
  await flows.home.stop();
});

test("a stream can only be drawn to an input that takes a stream with a common format", async () => {
  const { page, create, add, count } = flows;
  await create("Hall light");
  for (const name of ["Microphone", "Baby phone", "Speaker"]) await add("Objects", name);
  await page.waitFor(port("Speaker", "inputs.sound"));
  await page.click("button", "Show all");
  await page.standStill();
  await page.holdMouse(port("Microphone", "outputs.sound"));
  await page.moveMouse({ x: 30, y: 30 });
  await page.waitFor(`${port("Speaker", "inputs.sound")}.matching`);
  expect(await count(`${port("Speaker", "inputs.music")}.matching`)).toBe(0);
  expect(await count(`${port("Speaker", "inputs.volume")}.matching`)).toBe(0);
  await page.letGoOfMouse();
});

test("an input takes one stream, so a new one comes in place of the one before", async () => {
  const { link, untilLinks, untilSaved, flowGraph } = flows;
  await link(port("Baby phone", "outputs.sound"), port("Speaker", "inputs.sound"));
  await untilLinks(1);
  await link(port("Microphone", "outputs.sound"), port("Speaker", "inputs.sound"));
  await untilSaved();
  await flows.page.waitUntil("one link", `document.querySelectorAll("[data-link]").length === 1`);
  expect((await flowGraph("draft")).links.map(({ from }) => from)).toEqual([{ node: "n1", port: "outputs.sound" }]);
});

test("the sound arrives when the flow is deployed, and the link says that it is open", async () => {
  const { page, untilDeployed } = flows;
  expect(recordings.size).toBe(0);
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  await page.evaluate(`document.querySelector("[data-link]").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1 }))`);
  await page.waitFor(".details dd", "Open");
  expect(recordings.size).toBe(1);
  for (const stream of recordings) stream.send(new Uint8Array([1, 2, 3]));
  while (heard.length < 3) await flows.wall.get("wall/speaker");
  expect(heard).toEqual([1, 2, 3]);
});

test("the Explorer tells what is in a stream, without a control or a value", async () => {
  const { page } = flows;
  await page.click("nav a", "Explorer");
  await page.click(".objects button", "Speaker");
  await page.waitFor(".object .port .stream", "audio as pcm-s16");
  expect(await page.evaluate(`[...document.querySelectorAll(".object .port .stream")].map((cell) => cell.textContent)`)).toEqual(["audio as pcm-s16", "audio as mp3"]);
  await page.click(".objects button", "Baby phone");
  await page.waitFor(".object .port .out.stream", "audio as pcm-s16, 16 kHz, mono");
});
