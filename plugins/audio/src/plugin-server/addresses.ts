/** In milliseconds. How long an address may take to answer. */
const answerWithin = 10_000;
/** In characters. A list of stations is short. */
const longestList = 64 * 1024;

/** What an address leads to. */
export interface FoundAddress {
  /** What is to be decoded. It is another one when the address was that of a playlist. */
  readonly address: string;
  /** Whether it goes on until it is stopped, as a radio station does. A file has an end. */
  readonly isEndless: boolean;
}

/** Looks at what an address gives, since many radio stations publish the address of a playlist, in an `.m3u` or a `.pls` file. The first entry is then used. */
export async function findAddress(given: string, signal: AbortSignal, depth = 0): Promise<FoundAddress> {
  const address = checkedAddress(given);
  let response: Response;
  try {
    response = await fetch(address, { signal: AbortSignal.any([signal, AbortSignal.timeout(answerWithin)]) });
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof Error && error.name === "TimeoutError") throw new Error("The address does not answer");
    // Old stations answer in a manner that only ffmpeg understands. It says why if it cannot reach it either.
    return { address, isEndless: true };
  }
  if (!response.ok) {
    void response.body?.cancel();
    throw new Error(`The address answers with ${response.status} ${response.statusText}`.trim());
  }
  const isList = /mpegurl|scpls/i.test(response.headers.get("content-type") ?? "") || /\.(m3u8?|pls)$/i.test(new URL(address).pathname);
  if (!isList) {
    void response.body?.cancel();
    return { address, isEndless: !response.headers.has("content-length") };
  }
  const list = await textOf(response);
  // A stream in small files, which ffmpeg follows itself.
  if (list.includes("#EXT-X-")) return { address, isEndless: !list.includes("#EXT-X-ENDLIST") };
  const entry = list.split(/\r?\n/).map((line) => line.trim().replace(/^File\d+=/i, "")).find((line) => /^https?:\/\//i.test(line));
  if (!entry || depth === 3) throw new Error("The playlist has no address that can be played");
  return findAddress(entry, signal, depth + 1);
}

/** Fails for anything that is not on the web, such as a file on the computer. */
export function checkedAddress(given: string): string {
  const address = URL.parse(given.trim());
  if (!address || !["http:", "https:"].includes(address.protocol)) throw new Error("The address must begin with http:// or https://");
  return address.href;
}

async function textOf(response: Response): Promise<string> {
  let text = "";
  const decoder = new TextDecoder();
  for await (const piece of (response.body ?? []) as AsyncIterable<Uint8Array>) {
    text += decoder.decode(piece, { stream: true });
    if (text.length > longestList) break;
  }
  return text;
}
