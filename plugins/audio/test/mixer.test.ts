import { expect, test } from "bun:test";
import type { IncomingStream } from "@f1/sdk";
import { createMixer, longestWaiting, usualLoweredVolume, type Priority } from "../sdk/src/mixer.ts";

// What is heard in a browser when several things are played at once.

/** One byte of a made-up sound is one of 100 samples of a second, with two bytes each. */
const format = { audio: "pcm-s16", sampleRate: 100, channels: 1 };
const seconds = (count: number, letter: string) => new TextEncoder().encode(letter.repeat(count * 200));

/** A stream as a page gets it, to which the test sends. */
function madeUpStream() {
  const pieces: ((piece: { data: Uint8Array; isEnd: boolean }) => void)[] = [];
  const closed: (() => void)[] = [];
  let isClosed = false;
  const stream = {
    format,
    onPiece: (listener: never) => void pieces.push(listener),
    onClosed: (listener: () => void) => void closed.push(listener),
    close() {
      if (isClosed) return;
      isClosed = true;
      closed.forEach((listener) => listener());
    },
  } as unknown as IncomingStream;
  const send = (data: Uint8Array, isEnd = false) => pieces.forEach((listener) => listener({ data, isEnd }));
  return { stream, send, say: (text: string, isEnd = false) => send(new TextEncoder().encode(text), isEnd), end: () => send(new Uint8Array(), true), isClosed: () => isClosed };
}

interface MadeUpTrack {
  readonly priority: Priority;
  text: string;
  isStopped: boolean;
  /** As if all of it had been heard. */
  heard?: () => void;
}

function startMixer() {
  const tracks: MadeUpTrack[] = [];
  const volumes: Record<Priority, number> = { audio: 1, announcement: 1, alarm: 1 };
  const page = { isSilent: false };
  const mixer = createMixer({
    canPlay: () => !page.isSilent,
    setVolume: (priority, volume) => void (volumes[priority] = volume),
    begin(priority) {
      const track: MadeUpTrack = { priority, text: "", isStopped: false };
      tracks.push(track);
      return { add: (data) => void (track.text += new TextDecoder().decode(data)), end: (heard) => void (track.heard = heard), stop: () => void (track.isStopped = true) };
    },
  });
  const link = (priority: Priority) => {
    const made = madeUpStream();
    mixer.playLink(made.stream, priority);
    return made;
  };
  return { mixer, tracks, volumes, page, link };
}

test("an open stream alone changes nothing, and an announcement lowers the music until it has been heard", () => {
  const { mixer, tracks, volumes, link } = startMixer();
  const [music, announcement] = [link("audio"), link("announcement")];
  music.say("music");
  expect([mixer.isActive("audio"), mixer.isActive("announcement"), volumes.audio]).toEqual([true, false, 1]);
  announcement.say("Dinner");
  expect(volumes).toEqual({ audio: usualLoweredVolume, announcement: 1, alarm: 1 });
  music.say(" goes on");
  announcement.end();
  expect(volumes.audio).toBe(usualLoweredVolume);
  tracks[1]!.heard!();
  expect(volumes.audio).toBe(1);
  expect(tracks.map(({ text }) => text)).toEqual(["music goes on", "Dinner"]);
});

test("how much an announcement lowers the music can be changed, also while it is played", () => {
  const { mixer, volumes, link } = startMixer();
  const [music, announcement, alarm] = [link("audio"), link("announcement"), link("alarm")];
  mixer.setLoweredVolume(0.4);
  music.say("music");
  expect(volumes.audio).toBe(1);
  announcement.say("Dinner");
  expect(volumes.audio).toBe(0.4);
  mixer.setLoweredVolume(0);
  expect(volumes).toEqual({ audio: 0, announcement: 1, alarm: 1 });
  alarm.say("siren");
  mixer.setLoweredVolume(0.4);
  expect(volumes.audio).toBe(0);
});

test("an alarm mutes everything else, which goes on without being heard", () => {
  const { tracks, volumes, link } = startMixer();
  const [music, announcement, alarm] = [link("audio"), link("announcement"), link("alarm")];
  music.say("music");
  alarm.say("siren");
  announcement.say("Dinner", true);
  expect(volumes).toEqual({ audio: 0, announcement: 0, alarm: 1 });
  expect(tracks.map(({ text }) => text)).toEqual(["music", "siren", "Dinner"]);
  tracks[2]!.heard!();
  alarm.end();
  tracks[1]!.heard!();
  expect(volumes).toEqual({ audio: 1, announcement: 1, alarm: 1 });
});

test("announcements wait for each other, and so do alarms, and each is played from its beginning", () => {
  for (const priority of ["announcement", "alarm"] as const) {
    const { tracks, link } = startMixer();
    const [first, second, third] = [link(priority), link(priority), link(priority)];
    first.say("first");
    second.say("second", true);
    third.say("thi");
    first.say(", and more", true);
    expect(tracks.map(({ text }) => text)).toEqual(["first, and more"]);
    tracks[0]!.heard!();
    expect(tracks.map(({ text }) => text)).toEqual(["first, and more", "second"]);
    // One that has gone without a mark has ended too.
    third.say("rd");
    third.stream.close();
    tracks[1]!.heard!();
    expect(tracks[2]!.text).toBe("third");
    tracks[2]!.heard!();
  }
});

test("what waits longer than a minute is played live when it still goes on, and with its last minute when it has ended", () => {
  const { tracks, link } = startMixer();
  const [first, live, over] = [link("announcement"), link("announcement"), link("announcement")];
  first.say("first");
  for (let second = 0; second < longestWaiting + 5; second++) live.send(seconds(1, "l"));
  over.send(seconds(5, "a"));
  for (let second = 0; second < longestWaiting; second++) over.send(seconds(1, "b"));
  over.end();
  first.end();
  tracks[0]!.heard!();
  expect(tracks[1]!.text).toBe("");
  live.say("now", true);
  expect(tracks[1]!.text).toBe("now");
  tracks[1]!.heard!();
  expect(tracks[2]!.text).toBe("b".repeat(longestWaiting * 200));
});

test("the latest music replaces the one before it, which is not heard again until it begins anew", () => {
  const { mixer, tracks, link } = startMixer();
  const [radio, song] = [link("audio"), link("audio")];
  radio.say("radio");
  song.say("song");
  radio.say(" goes on");
  expect(tracks.map(({ text, isStopped }) => [text, isStopped])).toEqual([["radio", true], ["song", false]]);
  song.end();
  tracks[1]!.heard!();
  expect(mixer.isActive("audio")).toBe(false);
  radio.say(" and on", true);
  expect(tracks).toHaveLength(2);
  radio.say("again");
  expect(tracks[2]!.text).toBe("again");
});

test("two songs from the same source follow each other, and the end of the first is heard", () => {
  const { tracks, link } = startMixer();
  const player = link("audio");
  player.say("one", true);
  player.say("two", true);
  expect(tracks.map(({ text, isStopped }) => [text, isStopped])).toEqual([["one", false]]);
  tracks[0]!.heard!();
  expect(tracks[1]!.text).toBe("two");
});

test("a silent page plays nothing later of what it has missed", () => {
  const { mixer, tracks, page, link } = startMixer();
  page.isSilent = true;
  const [announcement, music] = [link("announcement"), link("audio")];
  announcement.say("missed", true);
  music.say("missed ");
  expect([mixer.isActive("announcement"), mixer.isActive("audio")]).toEqual([false, false]);
  page.isSilent = false;
  expect(tracks).toEqual([]);
  music.say("heard");
  expect(tracks.map(({ text }) => text)).toEqual(["heard"]);
});

test("one sound waits for an announcement with all that it has, and can be stopped before and after it began", async () => {
  const { mixer, tracks, volumes, link } = startMixer();
  const announcement = link("announcement");
  announcement.say("first");
  const [long, stopped] = [madeUpStream(), madeUpStream()];
  const [playing, waiting] = [long, stopped].map(({ stream }) => mixer.playSound(stream, "announcement", { sampleRate: 100, channels: 1 })) as [ReturnType<typeof mixer.playSound>, ReturnType<typeof mixer.playSound>];
  long.send(seconds(longestWaiting * 2, "x"), true);
  stopped.say("never heard");
  waiting.stop();
  await waiting.ended;
  expect(stopped.isClosed()).toBe(true);
  announcement.end();
  tracks[0]!.heard!();
  expect(tracks).toHaveLength(2);
  expect(tracks[1]!.text).toHaveLength(longestWaiting * 2 * 200);
  playing.stop();
  await playing.ended;
  expect(tracks[1]!.isStopped).toBe(true);
  expect([mixer.isActive("announcement"), volumes.audio]).toEqual([false, 1]);
});

test("a sound that has nothing in it, or is on a silent page, is over at once", async () => {
  const { mixer, page } = startMixer();
  const [empty, silent] = [madeUpStream(), madeUpStream()];
  const playing = mixer.playSound(empty.stream, "announcement", { sampleRate: 100, channels: 1 });
  empty.end();
  await playing.ended;
  page.isSilent = true;
  const missed = mixer.playSound(silent.stream, "announcement", { sampleRate: 100, channels: 1 });
  silent.say("Dinner", true);
  await missed.ended;
  expect(mixer.isActive("announcement")).toBe(false);
});
