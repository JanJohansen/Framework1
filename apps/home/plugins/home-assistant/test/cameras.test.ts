import { afterEach, expect, test } from "bun:test";
import type { IncomingStream } from "@f1/sdk";
import { connectToHomeAssistant } from "../src/plugin-server/home-assistant-connection.ts";
import type { FakeCameraOptions } from "./fake-camera.ts";
import { runPlugin, withDeviceForEachEntity, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

const entityId = "camera.garden";
const output = "camera-garden-video";
const address = `home-assistant/device/device-camera-garden:outputs.${output}` as const;
const pictures = { video: "mjpeg" };
const video = { video: "fmp4" };

let running: RunningPlugin;
afterEach(() => running.stop());

async function runCamera({ showsVideo = true, state = "idle", ...options }: FakeCameraOptions & { showsVideo?: boolean; state?: string } = {}) {
  running = await runPlugin(withDeviceForEachEntity({ entities: { [entityId]: { state, changed: 1700000000 } }, cameras: { [entityId]: options } }), {}, { showsVideo });
  return running.home.cameras[entityId]!;
}

/** What has arrived so far, each piece as a text. */
function collect(stream: IncomingStream) {
  const pieces: { text: string; canStart: boolean; isStartData: boolean }[] = [];
  let isClosed = false;
  stream.onPiece(({ data, canStart, isStartData }) => pieces.push({ text: new TextDecoder().decode(data), canStart: canStart ?? false, isStartData: isStartData ?? false }));
  stream.onClosed(() => (isClosed = true));
  return {
    pieces,
    get texts() {
      return pieces.map(({ text }) => text);
    },
    get isClosed() {
      return isClosed;
    },
  };
}

test("a camera has no video, and is asked for nothing, until an administrator has turned it on", async () => {
  const camera = await runCamera({ showsVideo: false });
  const { definition } = await running.readPorts(entityId);
  expect(Object.keys(definition?.outputs ?? {})).not.toContain(output);
  await expect(running.browser.receiveStream(address, [pictures])).rejects.toThrow();
  expect(camera.requests).toEqual([]);
  expect(running.home.received).not.toContain("camera/stream");

  await running.hub.configure("home-assistant/connection", { address: running.home.address, token: running.home.token, showsVideo: true });
  const device = await running.followPorts(entityId);
  await device.until((object) => object?.definition?.outputs?.[output] !== undefined);
});

test("a camera has an output with its video in both formats", async () => {
  const camera = await runCamera();
  expect((await running.readPorts(entityId)).definition?.outputs).toMatchObject({
    "camera-garden": { name: "Camera" },
    [output]: { portType: "stream", valueType: { type: "video@1", formats: [video, pictures] }, name: "Video" },
  });
  // Nobody looks, so nothing is asked for.
  expect(camera.requests).toEqual([]);
  expect(running.home.received).not.toContain("camera/stream");
});

for (const tellsLength of [true, false]) {
  test(`pictures arrive one by one, ${tellsLength ? "by the length that is told" : "also when no length is told"}`, async () => {
    const camera = await runCamera({ tellsLength });
    const opening = running.browser.receiveStream(address, [pictures]);
    await waitUntil(() => camera.watching === 1);
    // Without a length, a picture has ended when the next one begins.
    for (const picture of ["one", "two", "three"]) camera.showPicture(picture);
    const received = collect(await opening);
    await waitUntil(() => received.pieces.length >= 2);
    expect(received.texts.slice(0, 2)).toEqual(["one", "two"]);
    expect(camera.requests).toEqual([{ path: `/api/camera_proxy_stream/${entityId}`, hasToken: true }]);
  });
}

test("the camera rests when nobody looks any more", async () => {
  const camera = await runCamera();
  const opening = running.browser.receiveStream(address, [pictures]);
  await waitUntil(() => camera.watching === 1);
  camera.showPicture("one");
  const stream = await opening;
  stream.close();
  // It notices when it sends the next.
  await waitUntil(() => {
    camera.showPicture("more");
    return camera.watching === 0;
  });
});

test("a video begins with the latest part that can be shown by itself, and goes on with each part when it is there", async () => {
  const camera = await runCamera();
  camera.addPart("0.0", { begins: true });
  camera.addPart("0.1");
  camera.addPart("1.0", { begins: true });
  camera.addPart("1.1");
  const received = collect(await running.browser.receiveStream(address, [video]));
  await waitUntil(() => received.pieces.length === 3);
  camera.addPart("1.2");
  camera.addPart("2.0", { begins: true });
  camera.addPart("2.1");
  await waitUntil(() => received.pieces.length === 6);
  expect(received.pieces).toEqual([
    { text: "init", canStart: false, isStartData: true },
    { text: "1.0", canStart: true, isStartData: false },
    { text: "1.1", canStart: false, isStartData: false },
    { text: "1.2", canStart: false, isStartData: false },
    { text: "2.0", canStart: true, isStartData: false },
    { text: "2.1", canStart: false, isStartData: false },
  ]);
  // The address of the video is a secret by itself, so the token is not sent too.
  expect(camera.requests.some(({ hasToken }) => hasToken)).toBe(false);
});

test("a video that is told only in whole segments arrives too", async () => {
  const camera = await runCamera({ hasParts: false });
  camera.addPart("0", { begins: true });
  camera.addPart("1", { begins: true });
  const received = collect(await running.browser.receiveStream(address, [video]));
  await waitUntil(() => received.pieces.length === 2);
  camera.addPart("2", { begins: true });
  camera.addPart("3", { begins: true });
  await waitUntil(() => received.pieces.length === 4);
  expect(received.texts).toEqual(["init", "0", "1", "2"]);
});

test("the stream ends when the camera has restarted, since what comes then needs another beginning", async () => {
  const camera = await runCamera();
  camera.addPart("0.0", { begins: true });
  const received = collect(await running.browser.receiveStream(address, [video]));
  await waitUntil(() => received.pieces.length === 2);
  camera.restart();
  camera.addPart("1.0", { begins: true });
  await waitUntil(() => received.isClosed);
  expect(received.texts).toEqual(["init", "0.0"]);
});

test("whoever looks is told in words why there is no video", async () => {
  const camera = await runCamera();
  const failure = (format: object) => running.browser.receiveStream(address, [format as typeof pictures]).then(() => "", (error: Error) => error.message);
  camera.failWith(503);
  expect(await failure(pictures)).toBe("The camera is turned off in Home Assistant");
  camera.failWith(502);
  expect(await failure(pictures)).toBe("Home Assistant gets no picture from the camera");
  camera.failWith(404);
  const message = await failure(video);
  expect(message).toBe("Home Assistant has no video of the camera now");
  running.home.failWith(`The camera does not support it, ${running.home.token}`);
  const refused = await failure(video);
  expect(refused).toContain("does not support it");
  expect(refused).not.toContain(running.home.token);
});

test("the streams end when the connection to Home Assistant is lost", async () => {
  const camera = await runCamera();
  const opening = running.browser.receiveStream(address, [pictures]);
  await waitUntil(() => camera.watching === 1);
  camera.showPicture("one");
  const received = collect(await opening);
  running.home.disconnect();
  await waitUntil(() => received.isClosed);
});

test("the connection fetches nothing but video, and only when it may", async () => {
  await runCamera();
  const { home } = running;
  const connect = (showsVideo: boolean) => connectToHomeAssistant({ address: home.address, token: home.token, showsVideo, onEnd: () => {} });
  const { signal } = new AbortController();
  const allowed = await connect(true);
  for (const path of ["/api/states", "/api/hls/../states", "/api/camera_proxy_stream/../states", "/api/camera_proxy_stream/light.lamp", "//elsewhere/api/hls/ab/x.m3u8", "http://elsewhere/api/hls/ab/x.m3u8"]) {
    await expect(allowed.fetchVideo(path, signal)).rejects.toThrow("not an address of video");
  }
  const refused = await connect(false);
  await expect(refused.fetchVideo(`/api/camera_proxy_stream/${entityId}`, signal)).rejects.toThrow("Show video");
  await expect(refused.command("camera/stream", { entity_id: entityId, format: "hls" })).rejects.toThrow("Show video");
  allowed.close();
  refused.close();
});
