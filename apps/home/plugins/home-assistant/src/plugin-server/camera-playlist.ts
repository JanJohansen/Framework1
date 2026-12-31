/** A piece of a video that a playlist tells about: a whole segment, or a part of one that may not be finished yet. */
export interface PlaylistPart {
  /** The number of its segment. */
  readonly sequence: number;
  /** Its place in the segment, or `undefined` for a whole one. */
  readonly part: number | undefined;
  readonly address: string;
  /** Whether it can be shown without what came before. */
  readonly canStart: boolean;
  /** Another number than before means that it belongs to another video, such as after the camera has restarted. */
  readonly run: number;
}

export interface Playlist {
  /** Where the beginning of the video is, which says how it is compressed. */
  readonly beginning: string | undefined;
  readonly parts: readonly PlaylistPart[];
  /** Whether the server can hold back its answer until a certain part is there. */
  readonly canWait: boolean;
  /** How long a segment lasts, in milliseconds. */
  readonly segmentTime: number;
}

/** Reads a playlist of HLS, as Home Assistant writes it. An older segment is told as a whole, and the latest in parts. */
export function readPlaylist(text: string): Playlist {
  const parts: PlaylistPart[] = [];
  let [sequence, run, canWait, segmentTime] = [0, 0, false, 0];
  let beginning: string | undefined;
  /** The parts of the segment whose end has not been read. */
  let ofSegment: PlaylistPart[] = [];
  for (const line of text.split(/\r?\n/)) {
    const [, tag, value = ""] = /^#(EXT[\w-]*)(?::(.*))?$/.exec(line) ?? [];
    if (tag === "EXT-X-MEDIA-SEQUENCE") sequence = Number(value);
    else if (tag === "EXT-X-DISCONTINUITY-SEQUENCE") run = Number(value);
    else if (tag === "EXT-X-DISCONTINUITY") run++;
    else if (tag === "EXT-X-TARGETDURATION") segmentTime = Number(value) * 1000;
    else if (tag === "EXT-X-SERVER-CONTROL") canWait = value.includes("CAN-BLOCK-RELOAD=YES");
    else if (tag === "EXT-X-MAP") beginning = addressIn(value);
    else if (tag === "EXT-X-PART") ofSegment.push({ sequence, part: ofSegment.length, address: addressIn(value) ?? "", canStart: value.includes("INDEPENDENT=YES"), run });
    else if (line !== "" && !line.startsWith("#")) {
      parts.push(...(ofSegment.length > 0 ? ofSegment : [{ sequence, part: undefined, address: line, canStart: true, run }]));
      ofSegment = [];
      sequence++;
    }
  }
  return { beginning, parts: [...parts, ...ofSegment], canWait, segmentTime };
}

/** The playlist that the first one leads to, since that one only says which qualities there are. */
export function firstAddressIn(text: string): string | undefined {
  return text.split(/\r?\n/).find((line) => line !== "" && !line.startsWith("#"));
}

function addressIn(attributes: string): string | undefined {
  return /URI="([^"]*)"/.exec(attributes)?.[1];
}
