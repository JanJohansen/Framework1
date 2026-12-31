import { expect, test } from "bun:test";
import { readPiece, writePiece, type StreamFormat } from "@f1/protocol";
import { createStreams, streamPath, type StreamSocket } from "../src/streams.ts";

// What a slow receiver gets, with a socket that the test holds back.
const piece = (text: string, given: { canStart?: boolean; isStartData?: boolean; isEnd?: boolean } = {}) =>
  writePiece({ data: new TextEncoder().encode(text), ts: 1, canStart: true, isStartData: false, isEnd: false, ...given });

function slowSocket() {
  const socket = { got: [] as string[], isSlow: false, isClosed: false, send, close: () => void (socket.isClosed = true) };
  function send(data: Uint8Array) {
    const { data: content, isEnd } = readPiece(data)!;
    socket.got.push(new TextDecoder().decode(content) + (isEnd ? "." : ""));
    return socket.isSlow ? -1 : data.length;
  }
  return socket satisfies StreamSocket;
}

async function openOne(format: StreamFormat) {
  let sourceKey = "";
  const streams = createStreams<string>({
    askOwner(_owner, _address, _format, stream, answer) {
      sourceKey = stream.slice(streamPath.length);
      streams.opened(sourceKey, slowSocket());
      answer();
    },
  });
  const key = (await streams.receive("receiver", "owner", "a/b:outputs.c", format)).slice(streamPath.length);
  const socket = slowSocket();
  streams.opened(key, socket);
  return { streams, key, socket, send: (given: Uint8Array) => streams.received(sourceKey, given), end: () => streams.closed(sourceKey) };
}

test("a slow receiver loses pieces, and begins again where it can", async () => {
  const { streams, key, socket, send } = await openOne({ video: "h264" });
  send(piece("settings", { isStartData: true }));
  send(piece("whole"));
  socket.isSlow = true;
  send(piece("last before", { canStart: false }));
  send(piece("lost", { canStart: false }));
  send(piece("lost too"));
  socket.isSlow = false;
  streams.drained(key);
  send(piece("still lost", { canStart: false }));
  send(piece("whole again"));
  expect(socket.got).toEqual(["settings", "whole", "last before", "settings", "whole again"]);
  streams.stop();
});

test("a slow receiver is told that a part has ended", async () => {
  const { streams, key, socket, send } = await openOne({ audio: "pcm-s16" });
  socket.isSlow = true;
  send(piece("one"));
  send(piece("two", { isEnd: true }));
  socket.isSlow = false;
  streams.drained(key);
  expect(socket.got).toEqual(["one", "."]);
  streams.stop();
});

test("a stream that must be complete waits for a slow receiver, also after the source has ended it", async () => {
  const { streams, key, socket, send, end } = await openOne({ complete: true });
  socket.isSlow = true;
  for (const text of ["one", "two", "three"]) send(piece(text));
  end();
  expect(socket).toMatchObject({ got: ["one"], isClosed: false });
  streams.drained(key);
  expect(socket).toMatchObject({ got: ["one", "two"], isClosed: false });
  socket.isSlow = false;
  streams.drained(key);
  expect(socket).toMatchObject({ got: ["one", "two", "three"], isClosed: true });
});

test("a stream that must be complete is given up when far too much waits", async () => {
  const { streams, socket, send } = await openOne({ complete: true });
  socket.isSlow = true;
  const large = writePiece({ data: new Uint8Array(20 * 1024 * 1024), ts: 1, canStart: true, isStartData: false, isEnd: false });
  for (let number = 0; number < 5; number++) send(large);
  expect(socket.isClosed).toBe(true);
  streams.stop();
});
