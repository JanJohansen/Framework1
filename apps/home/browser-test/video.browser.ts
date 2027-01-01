// @plugins dashboard, explorer, flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { OutgoingStream } from "@f1/sdk";
import { settle } from "./home.ts";
import { node, port, startFlowHome, type FlowHome } from "./flow-home.ts";

// A made-up camera is seen in a flow, on a dashboard and in the Explorer. The tests build on each other, as a user does.
let flows: FlowHome;
/** Those who look at the camera now. */
const watching = new Set<OutgoingStream>();
/** How often somebody has begun to. */
let begun = 0;
let picture: Uint8Array;
/** An MP4 that a browser has made: its beginning, and the parts after it. */
let film: Uint8Array[] = [];

const fromPage = (text: string) => new Uint8Array(Buffer.from(text, "base64"));
const video = (...formats: object[]) => ({ portType: "stream", valueType: { type: "video@1", formats }, name: "Picture" });
const inView = ".video-picture img";
const untilWatched = async (count: number) => {
  // The hub tells the camera, which this program has.
  while (watching.size !== count) await settle(flows.wall);
};

/** The beginning of an MP4, and then each part with what it describes. */
function partsOf(file: Uint8Array): Uint8Array[] {
  const parts: Uint8Array[] = [];
  let from = 0;
  const view = new DataView(file.buffer, file.byteOffset, file.length);
  for (let place = 0; place + 8 <= file.length; ) {
    const size = view.getUint32(place);
    if (size < 8) break;
    const type = String.fromCharCode(...file.subarray(place + 4, place + 8));
    place += size;
    if (type !== "moov" && type !== "mdat") continue;
    parts.push(file.slice(from, place));
    from = place;
  }
  return parts;
}

beforeAll(async () => {
  flows = await startFlowHome();
  const { page, wall } = flows;
  picture = fromPage(await page.evaluate(`(() => { const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 180; const drawing = canvas.getContext("2d"); drawing.fillStyle = "#2a7"; drawing.fillRect(0, 0, 320, 180); return canvas.toDataURL("image/jpeg").split(",")[1]; })()`));
  wall.announce("door", {
    type: ["doorbell@1"],
    name: "Front door",
    definition: { outputs: { picture: video({ video: "mjpeg" }), rings: { portType: "state", valueType: "number@1", name: "Rings" } } },
    outputs: { rings: { value: 3 } },
    onStreamOutput: {
      picture(stream: OutgoingStream) {
        begun++;
        watching.add(stream);
        // Again and again, as a camera does, since somebody can come later than the others.
        const sending = setInterval(() => stream.send(picture), 100);
        stream.onClosed(() => {
          clearInterval(sending);
          watching.delete(stream);
        });
        stream.send(picture);
      },
    },
  } as never);
});
afterAll(() => flows.home.stop());

test("a node shows the video that is linked to it, before the flow is deployed", async () => {
  const { page, create, add, link, untilLinks, untilSaved, count } = flows;
  await create("Hall light");
  await add("Objects", "Front door");
  await add("Blocks", "Video");
  await page.waitFor(node("Video"), "Link a video to it");
  await page.click("button", "Show all");
  await page.standStill();
  expect(await count(`${node("Video")} .video-picture`)).toBe(0);
  await link(port("Front door", "outputs.picture"), port("Video", "inputs.video"));
  await untilLinks(1);
  await untilSaved();
  await page.waitUntil("the picture", `document.querySelector(${JSON.stringify(inView)})?.naturalWidth === 320`);
  await untilWatched(1);
});

test("a flow that runs does not keep the camera running", async () => {
  const { page, untilDeployed } = flows;
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  await page.evaluate(`document.querySelector("[data-link]").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1 }))`);
  await page.waitFor(".details dd", "Open while somebody looks");
  await page.click("nav a", "Explorer");
  await untilWatched(0);
  await settle(flows.wall);
  expect(watching.size).toBe(0);
});

test("the Explorer shows it when it is asked to", async () => {
  const { page, count } = flows;
  await page.click(".objects button", "Front door");
  await page.waitFor(".object .port .stream", "pictures (mjpeg)");
  expect(await count(".video-picture")).toBe(0);
  await page.click(".object .port .stream button", "Show");
  await page.waitUntil("the picture", `document.querySelector(${JSON.stringify(inView)})?.naturalWidth === 320`);
  await untilWatched(1);
  await page.click(".object .port .stream button", "Hide");
  await untilWatched(0);
});

test("the camera and the node are cards on a dashboard, and share one stream", async () => {
  const { page, wall, home } = flows;
  const before = begun;
  const cards = [{ key: "c1", x: 0, y: 0, width: 4, height: 4, type: "object", object: "wall/door" }, { key: "c2", x: 4, y: 0, width: 4, height: 4, type: "object", object: "flow/hall-light/n2" }];
  const board = (await wall.call("dashboard/dashboards:calls.create", { name: "Doors", layout: { screen: "computer", cards } } as never)) as string;
  await page.goTo(`${home.address}/#/dashboard/${board.split("/")[1]}`);
  await page.waitFor('[data-card="c1"]', "Rings");
  for (const card of ["c1", "c2"]) await page.waitFor(`[data-card="${card}"] .video-picture`);
  await untilWatched(1);
  await page.waitUntil("both pictures", `[...document.querySelectorAll(${JSON.stringify(inView)})].filter((image) => image.naturalWidth === 320).length === 2`);
  expect(begun).toBe(before + 1);
});

test("it says that the camera does not answer, and shows it again when it does", async () => {
  const { page } = flows;
  for (const stream of watching) stream.close();
  await page.waitFor(".video-picture [role=alert]", "The video has stopped");
  await page.waitUntilGone(".video-picture [role=alert]");
  await untilWatched(1);
});

test("a video in parts is played, and one that the browser does not know is replaced by pictures", async () => {
  const { page, wall } = flows;
  const recorded: string[] = await page.evaluate(`(async () => {
    const type = 'video/mp4; codecs="avc1.42E01E"';
    if (!MediaRecorder.isTypeSupported(type)) return [];
    const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 180;
    const drawing = canvas.getContext("2d"); let shade = 0;
    const timer = setInterval(() => { drawing.fillStyle = \`rgb(\${(shade += 5) % 255}, 90, 160)\`; drawing.fillRect(0, 0, 320, 180); }, 40);
    const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: type }), pieces = [];
    recorder.ondataavailable = ({ data }) => pieces.push(data);
    const isOver = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start(200);
    while (pieces.length < 6) await new Promise((resolve) => setTimeout(resolve, 50));
    recorder.stop(); await isOver; clearInterval(timer);
    const bytes = new Uint8Array(await new Blob(pieces).arrayBuffer());
    let text = ""; for (const byte of bytes) text += String.fromCharCode(byte);
    return [btoa(text)];
  })()`);
  expect(recorded).toHaveLength(1);
  film = partsOf(fromPage(recorded[0]!));
  expect(film.length).toBeGreaterThan(1);
  const asked: unknown[] = [];
  /** The unknown one has the same beginning, but its codec has a name that no browser knows. */
  const unknown = film[0]!.slice();
  unknown.set(new TextEncoder().encode("xvc1"), Buffer.from(unknown).lastIndexOf("avc1"));
  const announce = (id: string, name: string, start: Uint8Array) =>
    wall.announce(id, {
      type: ["doorbell@1"],
      name,
      definition: { outputs: { picture: video({ video: "fmp4" }, { video: "mjpeg" }) } },
      onStreamOutput: {
        picture(stream: OutgoingStream) {
          asked.push([id, stream.format.video]);
          if (stream.format.video === "mjpeg") return stream.send(picture);
          stream.send(start, { isStartData: true });
          for (const part of film.slice(1)) stream.send(part);
        },
      },
    } as never);
  announce("garden", "Garden", film[0]!);
  announce("shed", "Shed", unknown);
  await settle(wall);
  await page.click("nav a", "Explorer");
  await page.click(".objects button", "Garden");
  await page.click(".object .port .stream button", "Show");
  await page.waitUntil("the film", `document.querySelector(".video-picture video")?.readyState >= 2 && document.querySelector(".video-picture video").currentTime > 0`);
  await page.click(".objects button", "Shed");
  await page.waitFor(".object h2, .object header", "Shed");
  await page.click(".object .port .stream button", "Show");
  await page.waitUntil("pictures instead", `document.querySelector(${JSON.stringify(inView)})?.naturalWidth === 320`);
  expect(asked).toEqual([["garden", "fmp4"], ["shed", "fmp4"], ["shed", "mjpeg"]]);
});

test("a picture that is not in view does not count how long somebody has waited for it", async () => {
  const { page, count } = flows;
  await page.click(".objects button", "Garden");
  await page.click(".object .port .stream button", "Show");
  await page.waitFor(".video-picture");
  await page.evaluate(`document.querySelector(".video-picture").parentElement.style.cssText = "position: fixed; top: 200vh"`);
  await page.waitUntilGone(".video-picture .waiting");
  expect(await count(".video-picture [role=alert]")).toBe(0);
});
