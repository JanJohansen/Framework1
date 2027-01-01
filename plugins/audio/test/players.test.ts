import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { DecodedSource, Decoder } from "../src/plugin-server/decoder.ts";
import { managerId } from "../src/types/index.ts";
import { samplesOf, steadyWav } from "./made-up-wav.ts";
import { connectBrowser, startTestAudio, until, type RunningAudio } from "./running-audio.ts";

/** Gives what a test says, one time after the other, and remembers what it was asked for. */
const made = { isThere: true, asked: [] as DecodedSource[], stopped: 0, give: async function* (_signal: AbortSignal): AsyncGenerator<Uint8Array> {} };
const decoder: Decoder = {
  isThere: () => made.isThere,
  async *decode(source, signal) {
    made.asked.push(source);
    signal.addEventListener("abort", () => made.stopped++);
    yield* made.give(signal);
  },
};
const tone = (seconds: number, value = 1000) => new Uint8Array(new Int16Array(seconds * 96000).fill(value).buffer);

let audio: RunningAudio;
const endings: (() => unknown)[] = [];
beforeEach(async () => {
  Object.assign(made, { isThere: true, asked: [], stopped: 0, give: async function* () {} });
  audio = await startTestAudio({ decoder });
});
afterEach(async () => {
  for (const end of endings.splice(0)) await end();
  await audio.stop();
});

async function upload(fileName: string, content: Uint8Array): Promise<string> {
  const id = await audio.make("upload", { fileName, bytes: content.length });
  const stream = await audio.administrator.sendStream(`${managerId}:inputs.upload`, [{ upload: id, complete: true }]);
  stream.send(content, { isEnd: true });
  return audio.make("saveFile", { upload: id });
}
const ask = (name: string, given: Record<string, unknown>) => audio.make(name, given) as Promise<unknown>;
const messageOf = (work: Promise<unknown>) => work.then(() => "nothing", ({ message }) => message);
const call = (id: string, name: string) => audio.administrator.call(`${id}:calls.${name}`);
const set = (id: string, input: string, value: unknown) => audio.administrator.patch(id, { inputs: { [input]: { value } } });
async function makePlayer(inputs: Record<string, unknown> = {}): Promise<string> {
  const player = await audio.make("makePlayer", { name: "Siren" });
  for (const [input, value] of Object.entries(inputs)) {
    await set(player, input, value);
    await audio.untilIs(player, input, value);
  }
  return player;
}
/** All that a player sends. `bytes` and `ends` tell how much. The clock waits for it. */
async function listen(player: string) {
  const got = { pieces: [] as Uint8Array[], bytes: 0, ends: 0, close: () => {} };
  const stream = await audio.administrator.receiveStream(`${player}:outputs.audio`);
  got.close = () => stream.close();
  stream.onPiece(({ data, isEnd }) => {
    got.pieces.push(data);
    got.bytes += data.length;
    if (isEnd) got.ends++;
  });
  return got;
}
async function finishedOf(player: string): Promise<{ count: number }> {
  const got = { count: 0 };
  const subscription = audio.administrator.subscribe(`${player}:outputs.finished`);
  subscription.onEvent(() => got.count++);
  await subscription.ready;
  return got;
}
/** A web server on this computer. */
function serve(answer: (path: string) => Response): string {
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request) => answer(new URL(request.url).pathname) });
  endings.push(() => server.stop(true));
  return `http://127.0.0.1:${server.port}`;
}

/** What is in the folder Sounds, as the page gets it. */
const sounds = async () => (await audio.value(managerId, "_sounds")) as { source: string; name: string; format: string; bytes: number; seconds: number | null }[];

test("a WAV file is uploaded, listed with its length, played to its end, and removed", async () => {
  const file = await upload("Level alarm.wav", steadyWav(1.5));
  expect(file).toBe("sounds/Level alarm.wav");
  expect(await sounds()).toEqual([{ source: file, name: "Level alarm", format: "wav", bytes: 44 + 1.5 * 96000, seconds: 1.5 }]);
  // Where F1 looks when it makes a backup.
  expect(await readdir(`${audio.folder}/backed-up`)).toEqual(["Level alarm.wav"]);

  const player = await makePlayer({ source: file });
  const [got, finished] = await Promise.all([listen(player), finishedOf(player)]);
  await call(player, "play");
  await until(() => got.ends === 1 && finished.count === 1);
  expect(got.bytes).toBe(1.5 * 48000 * 4);
  expect(samplesOf(got.pieces[0]!).every((sample) => sample === 16384)).toBe(true);
  await audio.untilIs(player, "isPlaying", false);

  await ask("removeFile", { source: file });
  expect(await readdir(`${audio.folder}/backed-up`)).toEqual([]);
  expect(await sounds()).toEqual([]);
  await call(player, "play");
  await audio.untilIs(player, "error", ["The audio file is not there any more. Choose another one"]);
});

test("a file and a player are there after a restart, and one whose content is gone is not listed", async () => {
  const file = await upload("Bell.wav", steadyWav(0.2));
  const player = await makePlayer({ source: file, isRepeated: true });
  await audio.restart();
  await until(async () => (await audio.value(player, "source")) === file && (await audio.value(player, "isRepeated")) === true);
  await until(async () => (await sounds())[0]?.seconds === 0.2);
  await audio.restart(() => rm(`${audio.folder}/backed-up/Bell.wav`));
  await until(async () => (await sounds()).length === 0);
});

test("a file gets another name, also in the players that have it, and two never have the same", async () => {
  const [first, second] = [await upload("Bell.wav", steadyWav(0.2)), await upload("bell.wav", steadyWav(0.3))];
  expect(second).toBe("sounds/bell 2.wav");
  const player = await makePlayer({ source: first });
  expect(await ask("renameFile", { source: first, name: "Front: door?" })).toBe("sounds/Front door.wav");
  await audio.untilIs(player, "source", "sounds/Front door.wav");
  expect((await readdir(`${audio.folder}/backed-up`)).sort()).toEqual(["Front door.wav", "bell 2.wav"]);
  expect(await ask("renameFile", { source: second, name: "front door" })).toBe("sounds/front door 2.wav");
  // Names that Windows does not accept, or that are nothing without what is not allowed.
  expect(await ask("renameFile", { source: "sounds/Front door.wav", name: "CON" })).toBe("sounds/Audio CON.wav");
  expect(await ask("renameFile", { source: "sounds/Audio CON.wav", name: "../.." })).toBe("sounds/Audio.wav");
  expect(await messageOf(ask("removeFile", { source: "sounds/../../saved.db" }))).toContain("not there any more");
});

test("one player plays another sound when it is asked for, and keeps its own", async () => {
  const [bell, washer] = [await upload("Bell.wav", steadyWav(0.1)), await upload("Washer.wav", steadyWav(0.3))];
  const player = await makePlayer({ source: bell });
  const got = await listen(player);
  await audio.administrator.call(`${player}:calls.playSource`, { source: washer });
  await until(() => got.ends === 1);
  expect(got.bytes).toBe(0.3 * 48000 * 4);
  expect(await audio.value(player, "source")).toBe(bell);
  await audio.untilIs(player, "isPlaying", false);
  await call(player, "play");
  await until(() => got.ends === 2);
  expect(got.bytes).toBe(0.4 * 48000 * 4);
});

test("music is played from a folder that an administrator chooses, and nothing outside of it", async () => {
  const music = await mkdtemp(join(tmpdir(), "f1-music-"));
  endings.push(() => rm(music, { recursive: true, force: true }));
  await mkdir(join(music, "Jazz"));
  await Bun.write(join(music, "Jazz", "Evening.wav"), steadyWav(0.2));
  await Bun.write(join(music, "Cover.jpg"), "a picture");
  await Bun.write(join(dirname(music), "outside.wav"), steadyWav(0.2));
  endings.push(() => rm(join(dirname(music), "outside.wav"), { force: true }));
  expect(await ask("listMusic", {})).toEqual([]);
  await audio.administrator.patch("audio/settings", { config: { musicFolder: music } });
  await until(async () => ((await ask("listMusic", {})) as string[]).length > 0);
  expect(await ask("listMusic", {})).toEqual(["music/Jazz/Evening.wav"]);
  const player = await makePlayer({ source: "music/Jazz/Evening.wav" });
  const got = await listen(player);
  await call(player, "play");
  await until(() => got.ends === 1);
  expect(got.bytes).toBe(0.2 * 48000 * 4);
  // It is not in the backups.
  expect(await readdir(`${audio.folder}/backed-up`)).toEqual([]);
  for (const source of ["music/../outside.wav", "music/Cover.jpg", "music/Jazz", "music/Gone.wav"]) {
    await set(player, "source", source);
    await audio.untilIs(player, "source", source);
    await call(player, "play");
    await audio.untilIs(player, "error", ["The audio file is not there any more. Choose another one"]);
    await call(player, "stop");
    await audio.untilIs(player, "error", []);
  }
  await audio.administrator.patch("audio/settings", { config: { musicFolder: join(music, "nowhere") } });
  await until(async () => ((await audio.value("audio/settings", "error")) as string[] | undefined)?.[0]?.includes("There is no folder"));
});

/** A music folder with files whose lengths, in tenths of a second, tell them apart. The player that is returned has the folder Jazz. */
async function useMusic(inputs: Record<string, unknown> = {}, lengths: Record<string, number> = { "Jazz/1.wav": 1, "Jazz/2.wav": 2, "Jazz/Late/10.wav": 4, "Rock/1.wav": 8 }): Promise<string> {
  const music = await mkdtemp(join(tmpdir(), "f1-music-"));
  endings.push(() => rm(music, { recursive: true, force: true }));
  for (const [path, length] of Object.entries(lengths)) await Bun.write(join(music, path), length === 0 ? "no audio" : steadyWav(length / 10));
  await audio.administrator.patch("audio/settings", { config: { musicFolder: music } });
  await until(async () => ((await ask("listMusic", {})) as string[]).length > 0);
  return makePlayer({ folder: "music/Jazz/", ...inputs });
}
const tenth = 0.1 * 48000 * 4;

test("a player plays the files of its folder, one after the other, with next and previous", async () => {
  const player = await useMusic();
  // The choices of the source are in its value type, which the control gets.
  expect(((await audio.administrator.describe(player)).inputs.source as { valueType: unknown }).valueType).toEqual({ type: "audio.source@1", folder: "music/Jazz/" });
  const got = await listen(player);
  const playedFrom = async (name: string, lengths: number[]) => {
    const [bytes, ends] = [got.bytes, got.ends];
    await call(player, name);
    await until(() => got.ends === ends + 1);
    expect(got.bytes - bytes).toBe(lengths.reduce((sum, length) => sum + length, 0) * tenth);
    await audio.untilIs(player, "playedSource", "");
  };
  // Nothing is chosen, so it begins with the first one.
  await playedFrom("play", [1]);
  await playedFrom("next", [2]);
  await playedFrom("next", [4]);
  await playedFrom("next", [1]);
  await playedFrom("previous", [4]);
  await playedFrom("previous", [2]);
  // What is chosen is where it begins.
  expect(await audio.value(player, "source")).toBe("");
  await set(player, "source", "music/Jazz/2.wav");
  await audio.untilIs(player, "source", "music/Jazz/2.wav");
  await playedFrom("play", [2]);
  await playedFrom("next", [4]);
});

test("with autoplay, a player goes on through its folder, and says what it plays. With repeat, it begins again", async () => {
  const player = await useMusic({ hasAutoplay: true });
  const [got, finished] = await Promise.all([listen(player), finishedOf(player)]);
  const played: unknown[] = [];
  const subscription = audio.administrator.subscribe(`${player}:outputs.playedSource`);
  subscription.onChange(() => played.push((subscription.data as { value?: unknown } | undefined)?.value));
  await subscription.ready;
  played.length = 0;
  await call(player, "play");
  await until(() => finished.count === 1);
  await until(() => played.at(-1) === "");
  expect(played).toEqual(["music/Jazz/1.wav", "music/Jazz/2.wav", "music/Jazz/Late/10.wav", ""]);
  expect(got).toMatchObject({ bytes: 7 * tenth, ends: 1 });
  await set(player, "isRepeated", true);
  await audio.untilIs(player, "isRepeated", true);
  audio.whileWaiting = (time) => until(() => got.bytes / 192 >= Math.min(time, 2000));
  await call(player, "play");
  await until(() => got.bytes > 20 * tenth);
  await call(player, "stop");
  await until(() => got.ends === 2);
  expect(finished.count).toBe(1);
});

test("with shuffle, each file in the folder is played once", async () => {
  const player = await useMusic({ hasAutoplay: true, isShuffled: true });
  const [got, finished] = await Promise.all([listen(player), finishedOf(player)]);
  for (let round = 1; round < 6; round++) {
    await call(player, "play");
    await until(() => finished.count === round);
    await until(() => got.bytes === round * 7 * tenth);
  }
});

test("with autoplay, a file that cannot be played is passed over, and a folder with nothing else ends", async () => {
  made.isThere = false;
  const player = await useMusic({ hasAutoplay: true }, { "Jazz/1.wav": 1, "Jazz/2.wav": 0, "Jazz/3.wav": 4 });
  const [got, finished] = await Promise.all([listen(player), finishedOf(player)]);
  await call(player, "play");
  await until(() => finished.count === 1);
  expect(got.bytes).toBe(5 * tenth);
  const broken = await useMusic({ hasAutoplay: true, isRepeated: true }, { "Jazz/1.wav": 0, "Jazz/2.wav": 0 });
  await listen(broken);
  await call(broken, "play");
  await until(async () => ((await audio.value(broken, "error")) as string[]).length > 0 && (await audio.value(broken, "playedSource")) === "");
});

test("another folder clears a source that is not in it, a URL stays, and all of it is there after a restart", async () => {
  const player = await useMusic({ source: "music/Jazz/2.wav", isShuffled: true, hasAutoplay: true });
  await set(player, "folder", "music/Jazz/Late/");
  await audio.untilIs(player, "source", "");
  await set(player, "source", "https://radio.example/stream.mp3");
  await audio.untilIs(player, "source", "https://radio.example/stream.mp3");
  await set(player, "folder", "sounds/");
  await audio.untilIs(player, "folder", "sounds/");
  expect(await audio.value(player, "source")).toBe("https://radio.example/stream.mp3");
  await audio.restart();
  for (const [output, wanted] of [["folder", "sounds/"], ["isShuffled", true], ["hasAutoplay", true], ["playedSource", ""]] as const) await audio.untilIs(player, output, wanted);
  // There is nothing in it.
  expect(await messageOf(call(player, "next"))).toContain("There are no audio files in the folder");
});

test("an administrator sees the folders of the computer, and how many audio files are in each, and nobody else does", async () => {
  const place = await mkdtemp(join(tmpdir(), "f1-folders-"));
  endings.push(() => rm(place, { recursive: true, force: true }));
  for (const path of ["Disc 10/1.wav", "Disc 2/1.wav", "Disc 2/Cover.jpg", ".hidden/1.wav", "one.mp3", "two.flac", "private.txt"]) await Bun.write(join(place, path), "");
  const list = (folder: string) => ask("listFolders", { folder }) as Promise<{ path: string; parent: string | null; audioFiles: number; folders: { name: string; path: string }[] }>;
  const found = await list(place);
  expect(found).toEqual({ path: place, parent: dirname(place), audioFiles: 2, folders: ["Disc 2", "Disc 10"].map((name) => ({ name, path: join(place, name) })) });
  expect(JSON.stringify(found)).not.toContain("private");
  // From the top, one gets to everything.
  const top = await list("");
  expect(top.parent).toBeNull();
  expect(top.folders.length).toBeGreaterThan(0);
  expect(await messageOf(list(join(place, "nowhere")))).toContain("cannot be read");
  expect(await messageOf(list("Music"))).toContain("whole path");
  const visitor = await audio.hub.connect("visitor");
  expect(await messageOf(visitor.call(`${managerId}:calls.listFolders`, { folder: "" }))).not.toBe("nothing");
  // Pages read the list again when there is another music folder.
  await audio.administrator.patch("audio/settings", { config: { musicFolder: place } });
  await until(async () => String(await audio.value(managerId, "_musicFolder")).includes("f1-folders-"));
});

test("what was saved when files were objects is migrated", async () => {
  const old = (id: string, type: string, outputs: Record<string, unknown>) => ({ id, type, outputs });
  const saved = [
    old("file/siren", "audio.file@1", { format: "wav", bytes: 10, seconds: 0.2 }),
    old("player/alarm", "audio.player@1", { file: "audio/file/siren", address: "", isRepeated: true }),
    old("player/radio", "audio.player@1", { file: "audio/file/siren", address: "https://radio.example/stream", isRepeated: false }),
  ];
  await audio.restart(async () => {
    await Bun.write(`${audio.folder}/backed-up/siren.wav`, steadyWav(0.2));
    const plugin = await audio.hub.connect("audio", { secret: "made-up" });
    for (const { id, type, outputs } of saved) plugin.announce(id, { type: [type], name: id, persist: true, outputs: Object.fromEntries(Object.entries(outputs).map(([name, value]) => [name, { value }])) } as never);
    // The volume was in the settings, and not a port.
    plugin.announce("settings", { type: ["audio.settings@1"], definition: { config: { announcementVolume: { valueType: "number@1" } } } });
    plugin.announce("all-browsers", { type: ["audio.speaker-group@1"], persist: true, outputs: { _hasAll: { value: true } } });
    await until(async () => (await audio.administrator.get("audio/settings:online").catch(() => false)) === true);
    await audio.administrator.patch("audio/settings", { config: { announcementVolume: 25 } });
    await until(async () => (await audio.administrator.get("audio/player/radio").catch(() => undefined)) !== undefined);
    plugin.close();
  });
  await audio.untilIs("audio/player/alarm", "source", "sounds/siren.wav");
  await audio.untilIs("audio/player/radio", "source", "https://radio.example/stream");
  expect(await audio.value("audio/player/alarm", "isRepeated")).toBe(true);
  await audio.untilIs("audio/all-browsers", "announcementVolume", 25);
  await until(async () => (await audio.administrator.get("audio/file/siren").catch(() => undefined)) === undefined);
  const got = await listen("audio/player/alarm");
  await call("audio/player/alarm", "play");
  await until(() => got.bytes > 0);
  await call("audio/player/alarm", "stop");
});

test("a repeated file begins again until it is stopped, without an end mark in between", async () => {
  const player = await makePlayer({ source: await upload("Siren.wav", steadyWav(0.3)), isRepeated: true });
  const [got, finished] = await Promise.all([listen(player), finishedOf(player)]);
  audio.whileWaiting = (time) => until(() => got.bytes / 192 >= Math.min(time, 1000));
  await call(player, "play");
  await until(() => got.bytes > 4 * 0.3 * 48000 * 4);
  expect(got.ends).toBe(0);
  expect(await audio.value(player, "isPlaying")).toBe(true);
  await call(player, "stop");
  await until(() => got.ends === 1);
  await audio.untilIs(player, "isPlaying", false);
  expect(finished.count).toBe(0);
});

test("a file that is played once needs somebody who receives it, and one that is repeated waits", async () => {
  const file = await upload("Bell.wav", steadyWav(0.2));
  const player = await makePlayer({ source: file });
  await call(player, "play");
  await audio.untilIs(player, "error", ["Nobody receives the audio. Link it to something that plays it"]);
  await set(player, "isRepeated", true);
  await audio.untilIs(player, "isRepeated", true);
  await call(player, "play");
  await audio.untilIs(player, "isWaiting", true);
  await audio.untilIs(player, "error", []);
  const got = await listen(player);
  await until(() => got.bytes > 0);
  await audio.untilIs(player, "isWaiting", false);
  await call(player, "stop");
});

test("another format is decoded, and its length is known. Without ffmpeg the player says so", async () => {
  made.give = async function* () {
    // Divided in the middle of a sample.
    const all = tone(0.5);
    yield all.subarray(0, 1001);
    yield all.subarray(1001);
  };
  const file = await upload("Song.MP3", new Uint8Array(100));
  await until(async () => (await sounds())[0]?.seconds === 0.5);
  const player = await makePlayer({ source: file });
  const got = await listen(player);
  await call(player, "play");
  await until(() => got.ends === 1);
  expect(got.bytes).toBe(0.5 * 48000 * 4);
  expect(samplesOf(Buffer.concat(got.pieces)).every((sample) => sample === 1000)).toBe(true);

  made.isThere = false;
  await call(player, "play");
  await until(async () => ((await audio.value(player, "error")) as string[])[0]?.startsWith("ffmpeg is not installed"));
  await set(player, "source", await upload("Bell.wav", steadyWav(0.2)));
  await call(player, "play");
  await until(() => got.ends === 2);
  await set(player, "source", "http://127.0.0.1/radio");
  await audio.untilIs(player, "source", "http://127.0.0.1/radio");
  await call(player, "play");
  await until(async () => ((await audio.value(player, "error")) as string[])[0]?.startsWith("ffmpeg is not installed"));
});

test("a file that cannot be played is not kept", async () => {
  expect(await messageOf(upload("letter.wav", new TextEncoder().encode("A letter")))).toContain("cannot be played");
  expect(await messageOf(upload("letter.pdf", new Uint8Array(3)))).toContain("is not an audio file");
  expect(await messageOf(audio.make("upload", { fileName: "large.wav", bytes: 51 * 1024 * 1024 }))).toContain("larger than 50 MB");
  made.give = async function* () {
    throw new Error("Invalid data");
  };
  expect(await messageOf(upload("broken.mp3", new Uint8Array(3)))).toContain("Invalid data");
  const stream = audio.administrator.sendStream(`${managerId}:inputs.upload`, [{ upload: "made-up", complete: true }]);
  expect(await messageOf(stream)).toContain("asked for first");
  expect(await readdir(`${audio.folder}/backed-up`)).toEqual([]);
  expect(await readdir(`${audio.folder}/uploads`)).toEqual([]);
});

test("a station is played for as long as it sends, and again after an interruption", async () => {
  const address: string = serve((path): Response => (path === "/list.pls" ? new Response(`[playlist]\nFile1=${address}/radio\n`, { headers: { "Content-Type": "audio/x-scpls" } }) : new Response(new ReadableStream({ start: (control) => control.enqueue(new Uint8Array(3)) }))));
  made.give = async function* (signal) {
    yield tone(0.3);
    // The second time, it goes on.
    if (made.asked.length > 1) await new Promise((resolve) => signal.addEventListener("abort", resolve));
  };
  const player = await makePlayer({ source: `${address}/list.pls` });
  const [got, finished] = await Promise.all([listen(player), finishedOf(player)]);
  await call(player, "play");
  await until(() => got.bytes === 2 * 0.3 * 48000 * 4);
  expect(made.asked).toEqual([{ address: `${address}/radio` }, { address: `${address}/radio` }]);
  expect(got.ends).toBe(1);
  await audio.untilIs(player, "isPlaying", true);
  await audio.untilIs(player, "error", []);
  await call(player, "stop");
  await until(() => got.ends === 2 && made.stopped === 2);
  expect(finished.count).toBe(0);
});

test("nothing is decoded while nobody receives it, and a station goes on when somebody does", async () => {
  const address = serve(() => new Response(new ReadableStream({ start: (control) => control.enqueue(new Uint8Array(3)) })));
  let isWanted = true;
  made.give = async function* (signal) {
    while (!signal.aborted && isWanted) {
      yield tone(0.1);
      await Bun.sleep(1);
    }
  };
  endings.push(() => (isWanted = false));
  const player = await makePlayer({ source: address });
  await call(player, "play");
  await audio.untilIs(player, "isWaiting", true);
  await audio.untilIs(player, "error", []);
  expect(made.asked).toHaveLength(0);
  const first = await listen(player);
  await until(() => first.bytes > 0);
  expect(made.asked).toHaveLength(1);
  first.close();
  await audio.untilIs(player, "isPlaying", false);
  await audio.untilIs(player, "isWaiting", true);
  const second = await listen(player);
  await until(() => second.bytes > 0);
  expect(made.asked).toHaveLength(2);
  second.close();
  await audio.untilIs(player, "isWaiting", true);
  await call(player, "stop");
  await audio.untilIs(player, "isWaiting", false);
});

test("a browser listens to a player for itself, which is not heard anywhere else, and ends when it is over", async () => {
  const player = await makePlayer({ source: await upload("Bell.wav", steadyWav(0.2)), isRepeated: true });
  const others = await listen(player);
  const listenAlone = async () => {
    const stream = await audio.administrator.receiveStream(`${player}:outputs._preview`);
    const got = { bytes: 0, isClosed: false, close: () => stream.close() };
    stream.onPiece(({ data }) => (got.bytes += data.length));
    stream.onClosed(() => (got.isClosed = true));
    return got;
  };
  // Once, also when it is repeated.
  const alone = await listenAlone();
  await until(() => alone.isClosed);
  expect(alone.bytes).toBe(0.2 * 48000 * 4);
  expect(others.bytes).toBe(0);
  expect(await audio.value(player, "isPlaying")).toBe(false);

  // A station stops being decoded when the browser leaves.
  const address = serve(() => new Response(new ReadableStream({ start: (control) => control.enqueue(new Uint8Array(3)) })));
  made.give = async function* (signal) {
    yield tone(0.1);
    await new Promise((resolve) => signal.addEventListener("abort", resolve));
  };
  await set(player, "source", address);
  await audio.untilIs(player, "source", address);
  const station = await listenAlone();
  await until(() => station.bytes > 0);
  station.close();
  await until(() => made.stopped === 1);

  made.isThere = false;
  expect(await messageOf(listenAlone())).toStartWith("ffmpeg is not installed");
  expect(others.bytes).toBe(0);
});

test("only addresses on the web are played, and one that answers with an error says so", async () => {
  const player = await makePlayer({ source: "file:///etc/passwd" });
  await listen(player);
  await call(player, "play");
  await audio.untilIs(player, "error", ["The address must begin with http:// or https://"]);
  const address = serve(() => new Response("", { status: 404, statusText: "Not Found" }));
  await set(player, "source", address);
  await audio.untilIs(player, "source", address);
  await call(player, "play");
  await until(async () => ((await audio.value(player, "error")) as string[])[0]?.startsWith("The address answers with 404"));
  await call(player, "stop");
  expect(made.asked).toEqual([]);
});

test("a file at an address has an end, and it is heard in every browser through a group", async () => {
  const kitchen = await connectBrowser(audio.hub, "kitchen");
  await until(async () => ((await audio.value("audio/all-browsers", "_members")) as unknown[]).length === 1);
  const address = serve(() => new Response("12345"));
  made.give = async function* () {
    yield tone(0.2);
  };
  const player = await makePlayer({ source: address, isRepeated: true });
  const finished = await finishedOf(player);
  audio.administrator.announce("siren-link", { type: ["link@1"], from: `${player}:outputs.audio`, to: "audio/all-browsers:inputs.alarm" });
  // It waits for the link.
  await call(player, "play");
  await until(() => kitchen.heard.alarm !== "");
  expect(finished.count).toBe(0);
  await set(player, "isRepeated", false);
  await until(() => finished.count === 1 && kitchen.heard.alarm.endsWith("|"));
  await audio.untilIs("audio/all-browsers", "isPlaying", false);
});
