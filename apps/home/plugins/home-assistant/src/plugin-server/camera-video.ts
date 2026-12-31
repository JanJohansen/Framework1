import { setTimeout as wait } from "node:timers/promises";
import type { OutgoingStream, PieceOptions, StreamFormat } from "@f1/sdk";
import { firstAddressIn, readPlaylist, type PlaylistPart } from "./camera-playlist.ts";
import { picturesIn } from "./camera-pictures.ts";
import type { HomeAssistantConnection } from "./home-assistant-connection.ts";

/** What the video of a camera is offered as, the best first. */
export const cameraFormats = [{ video: "fmp4" }, { video: "mjpeg" }] as const satisfies StreamFormat[];

/** In milliseconds. The shortest time between two questions for the same playlist. */
const shortestPause = 100;

interface Piece {
  data: Uint8Array;
  options?: PieceOptions;
}

/**
 * Sends the video of a camera to a stream, until nobody receives it or the camera ends it. Finished when the first of it has come, and fails with words for the user when nothing does. F1
 * shares one stream among all that look at the same camera in the same format.
 */
export async function sendCameraVideo(connection: HomeAssistantConnection, entityId: string, stream: OutgoingStream): Promise<void> {
  const leaving = new AbortController();
  stream.onClosed(() => leaving.abort());
  const { signal } = leaving;
  const pieces = stream.format.video === "fmp4" ? partsOf(connection, entityId, signal) : picturesOf(connection, entityId, signal);
  const first = await pieces.next();
  if (first.done) throw new Error("The camera sends nothing");
  stream.send(first.value.data, first.value.options);
  void (async () => {
    try {
      for await (const { data, options } of pieces) stream.send(data, options);
    } catch (error) {
      if (!signal.aborted) console.error(`Home Assistant plugin: The video of ${entityId} has ended: ${(error as Error).message}`);
    }
    // Whoever still looks asks again.
    stream.close();
  })();
}

async function* picturesOf(connection: HomeAssistantConnection, entityId: string, signal: AbortSignal): AsyncGenerator<Piece> {
  for await (const data of picturesIn(await connection.fetchVideo(`/api/camera_proxy_stream/${entityId}`, signal))) yield { data };
}

/**
 * The video as Home Assistant makes it for its own pages, in HLS: a playlist that is read again and again, and tells about each part when it is there. It ends when a
 * part has been missed, or when the camera has begun another video.
 */
async function* partsOf(connection: HomeAssistantConnection, entityId: string, signal: AbortSignal): AsyncGenerator<Piece> {
  const { url } = (await connection.command("camera/stream", { entity_id: entityId, format: "hls" })) as { url: string };
  const read = async (address: string) => (await connection.fetchVideo(address, signal)).text();
  const load = async (address: string) => new Uint8Array(await (await connection.fetchVideo(address, signal)).arrayBuffer());
  const playlistAddress = besides(url, firstAddressIn(await read(url)) ?? "");

  /** The last that has been sent. */
  let last: PlaylistPart | undefined;
  let address = playlistAddress;
  while (!signal.aborted) {
    const { beginning, parts, canWait, segmentTime } = readPlaylist(await read(address));
    if (beginning === undefined) throw new Error("Home Assistant has the video in a form that F1 does not know");
    const next = last ? partsAfter(last, parts) : parts.slice(Math.max(0, parts.findLastIndex(({ canStart }) => canStart)));
    if (!next) return;
    if (!last && next[0]) yield { data: await load(besides(playlistAddress, beginning)), options: { isStartData: true } };
    for (const part of next) {
      yield { data: await load(besides(playlistAddress, part.address)), options: { canStart: part.canStart } };
      last = part;
    }
    const isWaitedFor = canWait && last?.part !== undefined;
    address = isWaitedFor ? `${playlistAddress}?_HLS_msn=${last!.sequence}&_HLS_part=${last!.part! + 1}` : playlistAddress;
    if (next.length === 0 || !isWaitedFor) await wait(isWaitedFor ? shortestPause : Math.max(shortestPause, segmentTime / 2), undefined, { signal });
  }
}

/** What comes after the last that was sent, or `undefined` when something has been missed or belongs to another video. */
function partsAfter(last: PlaylistPart, parts: readonly PlaylistPart[]): PlaylistPart[] | undefined {
  const place = parts.findIndex(({ sequence, part }) => sequence === last.sequence && part === last.part);
  const next = parts.slice(place + 1);
  return place < 0 || next.some(({ run }) => run !== last.run) ? undefined : next;
}

/** The whole path of an address in a playlist, which is told from where the playlist is. */
function besides(playlist: string, address: string): string {
  const base = "http://home-assistant";
  const url = new URL(address, new URL(playlist, base));
  // One that leads elsewhere is left as it is, and the connection refuses it.
  return url.origin === base ? url.pathname + url.search : url.href;
}
