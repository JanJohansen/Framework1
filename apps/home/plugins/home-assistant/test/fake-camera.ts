/**
 * A made-up camera of the made-up Home Assistant, which sends its video in both ways that Home Assistant has: pictures one after another, and a playlist with
 * the parts of a video. A test adds what the camera sees, and looks at what has been asked for.
 */
export interface FakeCamera {
  /** What has been asked for, without what follows the question mark, and whether the token was sent with it. */
  readonly requests: { path: string; hasToken: boolean }[];
  /** How many are being sent pictures now. */
  readonly watching: number;
  /** Sends a picture to everybody that gets pictures. */
  showPicture(picture: string): void;
  /** Adds a part to the video. One with `begins` begins a new segment, which can be shown without what came before. */
  addPart(data: string, options?: { begins?: boolean }): void;
  /** The camera has restarted, so what comes from now on belongs to another video. */
  restart(): void;
  /** Answers every request from now on with this status. */
  failWith(status: number | undefined): void;
  /** `undefined` when the path is not one of the camera. */
  answer(request: Request): Promise<Response | undefined>;
  /** What the command `camera/stream` gives. */
  readonly playlist: string;
}

export interface FakeCameraOptions {
  /** Whether each part is told as soon as it is there. Home Assistant can be set to tell only whole segments. */
  hasParts?: boolean;
  /** Whether the length of each picture is told. Not every camera does. */
  tellsLength?: boolean;
}

interface Segment {
  parts: string[];
  run: number;
}

const videoToken = "abc123def";

export function createFakeCamera(entityId: string, token: string, { hasParts = true, tellsLength = true }: FakeCameraOptions = {}): FakeCamera {
  const requests: FakeCamera["requests"] = [];
  const watchers = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const segments: Segment[] = [];
  let run = 0;
  let failure: number | undefined;
  let waiting: (() => void)[] = [];
  const base = `/api/hls/${videoToken}`;

  function pictures(): Response {
    let mine: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        mine = controller;
        watchers.add(controller);
      },
      cancel: () => void watchers.delete(mine),
    });
    return new Response(body, { headers: { "Content-Type": "multipart/x-mixed-replace; boundary=--frameboundary" } });
  }

  /** The last segment has not ended while the camera can still add to it. */
  function playlist(): string {
    const lines = ["#EXTM3U", "#EXT-X-VERSION:6", '#EXT-X-MAP:URI="init.mp4"', "#EXT-X-TARGETDURATION:0", "#EXT-X-MEDIA-SEQUENCE:0", "#EXT-X-DISCONTINUITY-SEQUENCE:0"];
    if (hasParts) lines.push("#EXT-X-SERVER-CONTROL:CAN-BLOCK-RELOAD=YES,PART-HOLD-BACK=2.000");
    segments.forEach((segment, sequence) => {
      if (segment.run !== (segments[sequence - 1]?.run ?? 0)) lines.push("#EXT-X-DISCONTINUITY");
      if (hasParts) segment.parts.forEach((_, part) => lines.push(`#EXT-X-PART:DURATION=1.000,URI="./segment/${sequence}.${part}.m4s"${part === 0 ? ",INDEPENDENT=YES" : ""}`));
      if (sequence < segments.length - 1) lines.push("#EXTINF:2.000,", `./segment/${sequence}.m4s`);
    });
    return `${lines.join("\n")}\n`;
  }

  async function video(url: URL): Promise<Response> {
    const name = url.pathname.slice(base.length + 1);
    if (name === "master_playlist.m3u8") return new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000,CODECS="avc1.640028"\nplaylist.m3u8\n');
    if (name === "init.mp4") return new Response("init");
    if (name === "playlist.m3u8") {
      const sequence = url.searchParams.get("_HLS_msn");
      const part = Number(url.searchParams.get("_HLS_part"));
      const isThere = () => segments.length - 1 > Number(sequence) || (segments[Number(sequence)]?.parts.length ?? 0) > part;
      while (sequence !== null && !isThere()) await new Promise<void>((resolve) => waiting.push(resolve));
      return new Response(playlist());
    }
    const [, sequence, part] = /^segment\/(\d+)(?:\.(\d+))?\.m4s$/.exec(name) ?? [];
    const parts = segments[Number(sequence)]?.parts;
    const data = part === undefined ? parts?.join("") : parts?.[Number(part)];
    return data === undefined ? new Response("Not found", { status: 404 }) : new Response(data);
  }

  function changed() {
    for (const go of waiting.splice(0)) go();
  }

  return {
    requests,
    get watching() {
      return watchers.size;
    },
    playlist: `${base}/master_playlist.m3u8`,
    showPicture(picture) {
      const length = tellsLength ? `Content-Length: ${picture.length}\r\n` : "";
      const bytes = new TextEncoder().encode(`--frameboundary\r\nContent-Type: image/jpeg\r\n${length}\r\n${picture}\r\n`);
      // In two pieces, since a network divides it anywhere.
      for (const watcher of watchers) for (const piece of [bytes.slice(0, 30), bytes.slice(30)]) watcher.enqueue(piece);
    },
    addPart(data, { begins = false } = {}) {
      if (begins) segments.push({ parts: [], run });
      segments.at(-1)!.parts.push(data);
      changed();
    },
    restart() {
      run++;
    },
    failWith(status) {
      failure = status;
    },
    async answer(request) {
      const url = new URL(request.url);
      const isPictures = url.pathname === `/api/camera_proxy_stream/${entityId}`;
      if (!isPictures && !url.pathname.startsWith(`${base}/`)) return undefined;
      const hasToken = request.headers.get("Authorization") === `Bearer ${token}`;
      requests.push({ path: url.pathname, hasToken });
      if (failure !== undefined) return new Response("No", { status: failure });
      if (!isPictures) return video(url);
      return hasToken ? pictures() : new Response("No", { status: 403 });
    },
  };
}
