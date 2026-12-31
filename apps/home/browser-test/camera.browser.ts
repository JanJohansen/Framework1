import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

// A browser is a camera when its user wants it, and the camera is on only while somebody looks. The tests build on each other.
let home: TestHome;
let page: Page;
let administrator: Client;

/** Instead of the camera, a green picture. `window.cameras` is how many are on. */
const madeUpCamera = `
  window.cameras = 0;
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
    if (window.refusesCamera) throw new DOMException("No", "NotAllowedError");
    const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 180;
    const drawing = canvas.getContext("2d"), draw = () => { drawing.fillStyle = "#2a7"; drawing.fillRect(0, 0, 320, 180); };
    draw();
    const timer = setInterval(draw, 40), media = canvas.captureStream(25), [track] = media.getTracks(), stop = track.stop.bind(track);
    window.cameras++;
    track.stop = () => { window.cameras--; clearInterval(timer); stop(); };
    return media;
  };`;

beforeAll(async () => {
  home = await startTestHome({ withVideo: true, withSpeech: true });
  administrator = await home.connectAdministrator();
  page = await home.openAsAdministrator();
  await page.prepare(madeUpCamera);
  await page.goTo(`${home.address}/#/video`);
  await page.reload();
});
afterAll(() => home.stop());

const found = async (type: string) => Object.keys(await administrator.get({ type } as never));
const untilFound = async (type: string, count: number) => {
  while ((await found(type)).length !== count) await Bun.sleep(5);
};

test("nothing is a camera until the user wants it", async () => {
  await page.waitFor(".quiet-text", "No browser is a camera right now");
  expect(await found("video.browser@1")).toEqual([]);
  expect(await page.evaluate("window.cameras")).toBe(0);
});

test("the camera is on while somebody looks, and the page says so", async () => {
  await page.click('section [aria-label="Use this browser as a camera"]');
  await untilFound("video.browser@1", 1);
  await page.waitUntil("the picture", `document.querySelector(".video-picture img")?.naturalWidth === 320`);
  const [id] = await found("video.browser@1");
  expect(((await administrator.get(id!)) as LiveObject).outputs.isWatched?.value).toBe(true);
  expect(await page.evaluate("window.cameras")).toBe(1);
  await page.waitFor(".sign.watched");
  await page.goTo(`${home.address}/#/explorer`);
  await page.waitUntil("the camera to be off", "window.cameras === 0");
  await page.waitUntilGone(".sign.watched");
});

test("another tab takes over neither the camera nor the sound, and the connection of this one stays", async () => {
  await page.goTo(`${home.address}/#/speech/browser`);
  await page.click('[aria-label="Use this browser as a microphone and a speaker"]');
  await untilFound("speech.browser@1", 1);
  await page.evaluate(`{ const other = document.createElement("iframe"); other.id = "other"; other.src = "/?other#/video"; other.style.cssText = "position: fixed; inset: 0; width: 900px; height: 900px; z-index: 9"; document.body.append(other); }`);
  await page.waitUntil("the other tab to say so", `document.querySelector("#other").contentDocument?.body?.textContent.includes("Another tab of this browser has the camera")`);
  // It sees the picture of the first one.
  await page.waitUntil("the camera to be on here", "window.cameras === 1");
  expect([(await found("video.browser@1")).length, (await found("speech.browser@1")).length]).toEqual([1, 1]);
  await page.evaluate(`document.querySelector("#other").remove()`);
  await page.waitUntil("the camera to be off", "window.cameras === 0");
});

test("what is wrong with the camera is told, and it is not a camera when it is turned off", async () => {
  await page.evaluate("window.refusesCamera = true");
  await page.goTo(`${home.address}/#/video`);
  await page.waitFor("section [role=alert]", "The browser does not allow the camera");
  await page.evaluate("window.refusesCamera = false");
  await page.waitUntil("the picture", `document.querySelector(".video-picture img")?.naturalWidth === 320`);
  await page.waitUntilGone("section [role=alert]");
  await page.click('section [aria-label="Use this browser as a camera"]');
  await untilFound("video.browser@1", 0);
  await page.waitUntil("the camera to be off", "window.cameras === 0");
});
