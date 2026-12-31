import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFfmpeg } from "../src/plugin-server/decoder.ts";
import { steadyWav } from "./made-up-wav.ts";

// With the real ffmpeg. They are left out on a computer without it. Nothing on the web is contacted.
const program = Bun.which("ffmpeg");
const withFfmpeg = test.skipIf(program === null);
let folder: string;
beforeAll(async () => void (folder = await mkdtemp(join(tmpdir(), "f1-ffmpeg-"))));
afterAll(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));

/** A file of 2 seconds in another format. */
async function made(name: string): Promise<string> {
  await Bun.write(join(folder, "tone.wav"), steadyWav(2, 0.1));
  const path = join(folder, name);
  await Bun.spawn([program!, "-nostdin", "-loglevel", "error", "-y", "-i", join(folder, "tone.wav"), path], { stdin: "ignore" }).exited;
  return path;
}
async function secondsOf(sound: AsyncIterable<Uint8Array>): Promise<number> {
  let length = 0;
  for await (const data of sound) length += data.length;
  return length / 192_000;
}
const signal = new AbortController().signal;

for (const format of ["mp3", "flac", "ogg", "opus", "m4a", "aac", "webm"]) {
  withFfmpeg(`a ${format} file is decoded`, async () => {
    // Some formats add a little silence at the ends.
    expect(Math.abs((await secondsOf(createFfmpeg().decode({ file: await made(`tone.${format}`) }, signal))) - 2)).toBeLessThan(0.2);
  });
}

withFfmpeg("an address is decoded, and what is no audio fails with a reason", async () => {
  const file = Bun.file(await made("served.mp3"));
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: ({ url }) => new Response(url.endsWith("mp3") ? file : "A letter to somebody") });
  try {
    expect(await secondsOf(createFfmpeg().decode({ address: `${server.url}tone.mp3` }, signal))).toBeGreaterThan(1.8);
    await expect(secondsOf(createFfmpeg().decode({ address: `${server.url}letter` }, signal))).rejects.toThrow();
  } finally {
    await server.stop(true);
  }
});

withFfmpeg("a playlist that leads to other files of the computer is refused", async () => {
  const path = join(folder, "list.mp3");
  await Bun.write(path, `#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:2,\nfile:${await made("secret.mp3")}\n#EXT-X-ENDLIST\n`);
  await expect(secondsOf(createFfmpeg().decode({ file: path }, signal))).rejects.toThrow();
});

withFfmpeg("it ends when nobody wants more", async () => {
  const control = new AbortController();
  const pieces = createFfmpeg().decode({ file: await made("long.mp3") }, control.signal)[Symbol.asyncIterator]();
  expect((await pieces.next()).done).toBe(false);
  control.abort();
  // What had been decoded already can still come.
  while (!(await pieces.next()).done);
});

test("without ffmpeg, it says so", async () => {
  const decoder = createFfmpeg(() => null);
  expect(decoder.isThere()).toBe(false);
  await expect(secondsOf(decoder.decode({ file: "x.mp3" }, signal))).rejects.toThrow("ffmpeg is not installed");
});
