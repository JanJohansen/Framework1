import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineType, type Client, type IncomingStream, type LiveObject, type OutgoingStream } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle, until } from "./helpers.ts";

// Continuous data goes through the hub on connections of its own, from an output to those who receive it, and from a sender to an input.
const low = { audio: "pcm-s16", sampleRate: 16000, channels: 1 };
const high = { audio: "pcm-s16", sampleRate: 48000, channels: 1 };
const microphone = defineType({
  name: "acme.microphone@1",
  outputs: {
    sound: { portType: "stream", valueType: { type: "audio@1", formats: [low, high] } },
    file: { portType: "stream", valueType: { type: "bytes@1", formats: [{ complete: true }] } },
  },
});
const speaker = defineType({
  name: "acme.speaker@1",
  inputs: { sound: { portType: "stream", valueType: { type: "audio@1", formats: [high, low] } }, volume: { portType: "state", valueType: "number@1" } },
});
const mixer = defineType({
  name: "acme.mixer@1",
  inputs: { sound: { portType: "stream", valueType: { type: "audio@1", formats: [high, low] }, severalSenders: true } },
});

let hub: TestHub;
let source: Client;
let target: Client;
let other: Client;
/** The streams that the microphone has been asked for, and that have not ended. */
let sending: OutgoingStream[];
let started: number;
/** What the speaker receives now. */
let hearing: IncomingStream[];
let heard: string[];

beforeEach(async () => {
  hub = await startTestHub();
  [source, target, other] = await Promise.all([hub.connect("source"), hub.connect("target"), hub.connect("other")]);
  sending = [];
  started = 0;
  hearing = [];
  heard = [];
});
afterEach(() => hub.stop());

const bytes = (text: string) => new TextEncoder().encode(text);
const text = (data: Uint8Array) => new TextDecoder().decode(data);

function keep(stream: OutgoingStream) {
  started++;
  sending.push(stream);
  stream.onClosed(() => void sending.splice(sending.indexOf(stream), 1));
}
const announceMicrophone = (client = source) => client.announce("microphone", { type: [microphone], onStreamOutput: { sound: keep, file: keep } });
function announceSpeaker(client = target) {
  return client.announce("speaker", {
    type: [speaker],
    onInput: { volume: () => {} },
    onStreamInput: {
      sound(stream) {
        hearing.push(stream);
        stream.onPiece(({ data, isEnd }) => heard.push(text(data) + (isEnd ? "." : "")));
        stream.onClosed(() => void hearing.splice(hearing.indexOf(stream), 1));
      },
    },
  });
}
function collect(stream: IncomingStream): string[] {
  const got: string[] = [];
  stream.onPiece(({ data }) => got.push(text(data)));
  return got;
}
const link = (more: object = {}) => other.announce("link", { type: ["link@1"], from: "source/microphone:outputs.sound", to: "target/speaker:inputs.sound", ...more });
const linkNow = async () => (await other.get("other/link")) as LiveObject;

test("a receiver gets what the source sends, in the format that it wants most", async () => {
  announceMicrophone();
  await settle(source);
  const stream = await other.receiveStream("source/microphone:outputs.sound", [high, low]);
  expect(stream.format).toEqual(high);
  expect(sending[0]!.format).toEqual(high);
  const got = collect(stream);
  sending[0]!.send(bytes("one"));
  sending[0]!.send(bytes("two"));
  await until(() => got.length === 2);
  expect(got).toEqual(["one", "two"]);
});

test("the source starts with the first receiver, is shared, and stops after the last", async () => {
  announceMicrophone();
  await settle(source);
  expect(started).toBe(0);
  const first = await other.receiveStream("source/microphone:outputs.sound", [low]);
  const second = await target.receiveStream("source/microphone:outputs.sound", [low]);
  expect(started).toBe(1);
  const third = await target.receiveStream("source/microphone:outputs.sound", [high]);
  expect(started).toBe(2);
  const [one, two] = [collect(first), collect(second)];
  sending[0]!.send(bytes("a"));
  await until(() => one.length === 1 && two.length === 1);
  first.close();
  third.close();
  await until(() => sending.length === 1);
  sending[0]!.send(bytes("b"));
  await until(() => two.length === 2);
  second.close();
  await until(() => sending.length === 0);
});

test("an input that does not say everything about its format takes the sound of any sender, and gets the format of that one", async () => {
  const got: unknown[] = [];
  target.announce("recorder", { type: ["acme.recorder@1"], definition: { inputs: { sound: { portType: "stream", valueType: { type: "audio@1", formats: [{ audio: "pcm-s16" }] } } } }, onStreamInput: { sound: (stream: IncomingStream) => got.push(stream.format) } } as never);
  await settle(target);
  const stream = await other.sendStream("target/recorder:inputs.sound", [{ audio: "opus" }, low]);
  expect([stream.format, ...got]).toEqual([low, low]);
  stream.close();
});

test("a format that is not offered is refused, and the error lists those that are", async () => {
  announceMicrophone();
  await settle(source);
  expect(await expectError(other.receiveStream("source/microphone:outputs.sound", [{ audio: "opus" }]), "no-format")).toContain("48000");
  expect(started).toBe(0);
});

test("what is not a stream, is not there or is offline cannot be opened", async () => {
  announceMicrophone();
  announceSpeaker();
  await settle(source, target);
  await expectError(other.receiveStream("source/nothing:outputs.sound", [low]), "not-found");
  await expectError(other.receiveStream("source/microphone:outputs.error", [low]), "not-found");
  await expectError(other.sendStream("target/speaker:inputs.volume", [low]), "not-found");
  source.close();
  await until(() => other.receiveStream("source/microphone:outputs.sound", [low]).then(() => false, ({ code }) => code === "offline"));
});

test("one that begins later starts where it can, after the start data", async () => {
  announceMicrophone();
  await settle(source);
  const first = collect(await other.receiveStream("source/microphone:outputs.sound", [low]));
  sending[0]!.send(bytes("settings"), { isStartData: true });
  sending[0]!.send(bytes("whole"));
  await until(() => first.length === 2);
  const later = collect(await target.receiveStream("source/microphone:outputs.sound", [low]));
  sending[0]!.send(bytes("change"), { canStart: false });
  sending[0]!.send(bytes("whole again"));
  await until(() => later.length === 2);
  expect(first).toEqual(["settings", "whole", "change", "whole again"]);
  expect(later).toEqual(["settings", "whole again"]);
});

test("a sender gives an input a stream, and a second one is told that it is busy", async () => {
  announceSpeaker();
  await settle(target);
  const stream = await other.sendStream("target/speaker:inputs.sound", [low]);
  expect(stream.format).toEqual(low);
  stream.send(bytes("hello"));
  stream.send(new Uint8Array(), { isEnd: true });
  await until(() => heard.length === 2);
  expect(heard).toEqual(["hello", "."]);
  await expectError(source.sendStream("target/speaker:inputs.sound", [low]), "busy");
  stream.close();
  await until(() => hearing.length === 0);
  await until(() => source.sendStream("target/speaker:inputs.sound", [low]).then(() => true, () => false));
});

test("an owner that fails to start is told about, and nothing is left open", async () => {
  source.announce("microphone", { type: [microphone], onStreamOutput: { sound: () => { throw new Error("The cable is out"); } } });
  await settle(source);
  expect(await expectError(other.receiveStream("source/microphone:outputs.sound", [low]), "failed")).toBe("The cable is out");
  announceMicrophone();
  await settle(source);
  await other.receiveStream("source/microphone:outputs.sound", [low]);
  expect(started).toBe(1);
});

test("a stream ends when the source or the receiver has gone", async () => {
  announceMicrophone();
  await settle(source);
  const stream = await other.receiveStream("source/microphone:outputs.sound", [low]);
  other.close();
  await until(() => sending.length === 0);
  const again = await target.receiveStream("source/microphone:outputs.sound", [low]);
  let isClosed = false;
  again.onClosed(() => (isClosed = true));
  source.close();
  await until(() => isClosed);
  expect(stream).toBeDefined();
});

test("streams end with their scope", async () => {
  announceMicrophone();
  await settle(source);
  const scope = other.scope();
  await scope.receiveStream("source/microphone:outputs.sound", [low]);
  scope.close();
  await until(() => sending.length === 0);
});

test("a stream that must be complete loses nothing, also when it is sent before anybody can read it", async () => {
  announceMicrophone();
  await settle(source);
  const stream = await other.receiveStream("source/microphone:outputs.file", [{}]);
  for (let number = 0; number < 2000; number++) sending[0]!.send(new Uint8Array(10_000).fill(number % 251));
  sending[0]!.close();
  let count = 0;
  let isRight = true;
  let isClosed = false;
  stream.onPiece(({ data }) => (isRight &&= data.length === 10_000 && data[0] === count++ % 251));
  stream.onClosed(() => (isClosed = true));
  await until(() => isClosed);
  expect({ count, isRight }).toEqual({ count: 2000, isRight: true });
});

test("what is over before the receiver has connected is still received, also when it need not be complete", async () => {
  source.announce("microphone", {
    type: [microphone],
    onStreamOutput: {
      sound(stream) {
        stream.send(bytes("ding"));
        stream.close();
      },
    },
  });
  await settle(source);
  const received: string[] = [];
  const stream = await target.receiveStream("source/microphone:outputs.sound");
  stream.onPiece(({ data }) => received.push(text(data)));
  const { promise: closed, resolve } = Promise.withResolvers<void>();
  stream.onClosed(resolve);
  await closed;
  expect(received).toEqual(["ding"]);
});

test("much data that must be complete reaches several receivers", async () => {
  announceMicrophone();
  await settle(source);
  const [first, second] = await Promise.all([target, other].map(async (client) => collect(await client.receiveStream("source/microphone:outputs.file"))));
  for (let number = 0; number < 200; number++) sending[0]!.send(new Uint8Array(100_000));
  sending[0]!.send(bytes("last"));
  await until(() => first!.at(-1) === "last" && second!.at(-1) === "last");
  expect([first!.length, second!.length]).toEqual([201, 201]);
});

test("nobody gets in with an address that was not given out", async () => {
  const socket = new WebSocket(`${hub.url}/f1/stream/${"0".repeat(64)}`);
  const closed = Promise.withResolvers<void>();
  socket.onclose = () => closed.resolve();
  await closed.promise;
});

test("a link carries a stream, and says that it does", async () => {
  announceMicrophone();
  announceSpeaker();
  await settle(source, target);
  link();
  await until(() => hearing.length === 1);
  expect(hearing[0]!.format).toEqual(high);
  sending[0]!.send(bytes("hi"), { isEnd: true });
  await until(() => heard.length === 1);
  expect(heard).toEqual(["hi."]);
  await until(async () => (await linkNow()).outputs.value?.value === true);
  await expectError(source.sendStream("target/speaker:inputs.sound", [low]), "busy");
});

test("a link that is disabled or removed ends its stream", async () => {
  announceMicrophone();
  announceSpeaker();
  await settle(source, target);
  const made = link();
  await until(() => hearing.length === 1);
  made.patch({ outputs: { disabled: { value: true } } });
  await until(() => hearing.length === 0 && sending.length === 0);
  made.patch({ outputs: { disabled: { value: false } } });
  await until(() => hearing.length === 1);
  made.remove();
  await until(() => hearing.length === 0 && sending.length === 0);
});

test("a link opens its stream again when an end has been away", async () => {
  announceSpeaker();
  announceMicrophone();
  await settle(source, target);
  link();
  await until(() => hearing.length === 1);
  source.close();
  await until(() => hearing.length === 0);
  announceMicrophone(await hub.connect("source"));
  await until(() => hearing.length === 1);
  target.close();
  await until(() => sending.length === 0);
  announceSpeaker(await hub.connect("target"));
  await until(() => hearing.length === 1);
  await until(async () => ((await linkNow()).outputs.error?.value as string[] | undefined)?.length === 0);
});

test("an input follows one stream at a time, and the second link takes over", async () => {
  announceMicrophone();
  announceSpeaker();
  await settle(source, target);
  const first = link();
  await until(() => hearing.length === 1);
  other.announce("second", { type: ["link@1"], from: "source/microphone:outputs.sound", to: "target/speaker:inputs.sound" });
  await until(async () => (((await other.get("other/second")) as LiveObject).outputs.error?.value as string[] | undefined)?.length === 1);
  first.remove();
  await until(async () => ((await other.get("other/second")) as LiveObject).outputs.value?.value === true);
});

/** An object whose input accepts several senders, with what it gets from each of them, in the order in which they came. */
function announceMixer() {
  const senders: { heard: string[]; isClosed: boolean; format: unknown }[] = [];
  target.announce("mixer", {
    type: [mixer],
    onStreamInput: {
      sound(stream) {
        const sender = { heard: [] as string[], isClosed: false, format: stream.format as unknown };
        senders.push(sender);
        stream.onPiece(({ data }) => sender.heard.push(text(data)));
        stream.onClosed(() => (sender.isClosed = true));
      },
    },
  });
  return senders;
}

test("an input that accepts several senders gets each as a stream of its own, and is told when each has ended", async () => {
  const senders = announceMixer();
  await settle(target);
  const first = await source.sendStream("target/mixer:inputs.sound", [low]);
  const second = await other.sendStream("target/mixer:inputs.sound", [high]);
  // Also two from the same client.
  const third = await other.sendStream("target/mixer:inputs.sound", [low]);
  expect(senders.map(({ format }) => format)).toEqual([low, high, low]);
  first.send(bytes("one"));
  second.send(bytes("two"));
  third.send(bytes("three"));
  await until(() => senders.every(({ heard }) => heard.length === 1));
  expect(senders.map(({ heard }) => heard)).toEqual([["one"], ["two"], ["three"]]);
  second.close();
  await until(() => senders[1]!.isClosed);
  first.send(bytes("still here"));
  await until(() => senders[0]!.heard.length === 2);
  expect(senders.map(({ isClosed }) => isClosed)).toEqual([false, true, false]);
});

test("several links lead to an input that accepts several senders, also while a client sends to it", async () => {
  const senders = announceMixer();
  announceMicrophone();
  announceMicrophone(other);
  await settle(source, target, other);
  await other.sendStream("target/mixer:inputs.sound", [low]);
  const to = "target/mixer:inputs.sound";
  const first = link({ to });
  other.announce("second", { type: ["link@1"], from: "other/microphone:outputs.sound", to });
  const isOpen = async (id: string) => ((await other.get(id)) as LiveObject).outputs.value?.value === true;
  await until(async () => (await isOpen("other/link")) && (await isOpen("other/second")));
  expect(senders.map(({ isClosed }) => isClosed)).toEqual([false, false, false]);
  first.remove();
  await until(() => senders.some(({ isClosed }) => isClosed));
  expect(senders.filter(({ isClosed }) => isClosed)).toHaveLength(1);
  expect(await isOpen("other/second")).toBe(true);
});

test("only an input that takes a stream can accept several senders", async () => {
  const errors: string[] = [];
  const client = await hub.connect("wrong");
  client.onError(({ message }) => errors.push(message));
  const sound = { portType: "stream", valueType: "audio@1" } as const;
  client.announce("a", { type: ["acme.a@1"], definition: { inputs: { on: { portType: "state", valueType: "boolean@1", severalSenders: true } } }, onInput: { on: () => {} } } as never);
  client.announce("b", { type: ["acme.b@1"], definition: { outputs: { sound: { ...sound, severalSenders: true } } }, onStreamOutput: { sound: () => {} } } as never);
  client.announce("c", { type: ["acme.c@1"], definition: { inputs: { sound: { ...sound, severalSenders: "yes" } } }, onStreamInput: { sound: () => {} } } as never);
  await until(() => errors.length === 3);
  for (const error of errors) expect(error).toContain('"severalSenders"');
});

test("a value cannot be given to an input that takes a stream", async () => {
  announceSpeaker();
  await settle(target);
  await expectError(other.patch("target/speaker", { inputs: { sound: { value: 1 } } }), "invalid");
});
