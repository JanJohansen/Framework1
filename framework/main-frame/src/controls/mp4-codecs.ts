/** Reads what an MP4 is compressed with, in the names that a browser wants, such as `avc1.640029`. A camera says it nowhere else. */

/** How much there is in an entry before the boxes inside it. */
const beforeSettings: Readonly<Record<string, number>> = { avc1: 78, avc3: 78, hvc1: 78, hev1: 78, mp4a: 28, Opus: 28 };
const hex = (byte: number) => byte.toString(16).padStart(2, "0");

/** The boxes that `data` consists of. One that is cut off ends it. */
function* boxesIn(data: Uint8Array): Generator<{ type: string; content: Uint8Array }> {
  const view = new DataView(data.buffer, data.byteOffset, data.length);
  for (let place = 0; place + 8 <= data.length; ) {
    const size = view.getUint32(place);
    if (size < 8 || place + size > data.length) return;
    yield { type: String.fromCharCode(...data.subarray(place + 4, place + 8)), content: data.subarray(place + 8, place + size) };
    place += size;
  }
}

/** Everything at a path of boxes, such as those of all tracks. */
function find(data: Uint8Array, [first, ...rest]: readonly string[]): Uint8Array[] {
  const found = [...boxesIn(data)].filter(({ type }) => type === first).map(({ content }) => content);
  return rest.length === 0 ? found : found.flatMap((content) => find(content, rest));
}

/** The codecs of all tracks, from the beginning of the file, which has its box `moov`. One that is not known here is left out. */
export function codecsIn(start: Uint8Array): string[] {
  return find(start, ["moov", "trak", "mdia", "minf", "stbl", "stsd"]).flatMap((descriptions) =>
    [...boxesIn(descriptions.subarray(8))].flatMap(({ type, content }) => {
      const before = beforeSettings[type];
      if (before === undefined) return [];
      if (type === "Opus") return ["opus"];
      const settings = [...boxesIn(content.subarray(before))];
      const at = (name: string) => settings.find((each) => each.type === name)?.content;
      const codec = type.startsWith("avc") ? h264(type, at("avcC")) : type === "mp4a" ? aac(at("esds")) : h265(type, at("hvcC"));
      return codec === undefined ? [] : [codec];
    }),
  );
}

function h264(type: string, settings: Uint8Array | undefined): string | undefined {
  return settings && settings.length >= 4 ? `${type}.${[...settings.subarray(1, 4)].map(hex).join("")}` : undefined;
}

/** The parts are the profile, which others it is like, the level, and what it does without. They are described in ISO/IEC 14496-15, annex E. */
function h265(type: string, settings: Uint8Array | undefined): string | undefined {
  if (!settings || settings.length < 13) return undefined;
  const profile = settings[1]!;
  const alike = [...settings.subarray(2, 6)].map((byte) => byte.toString(2).padStart(8, "0")).join("");
  const reversed = parseInt([...alike].reverse().join(""), 2).toString(16);
  const without = [...settings.subarray(6, 12)];
  while (without.at(-1) === 0) without.pop();
  return [type, `${["", "A", "B", "C"][profile >> 6]}${profile & 31}`, reversed, `${profile & 32 ? "H" : "L"}${settings[12]}`, ...without.map((byte) => byte.toString(16).toUpperCase())].join(".");
}

/** The settings are descriptions inside each other: 3 has 4, which has the type, and 5 inside it, which begins with the type of AAC. */
function aac(settings: Uint8Array | undefined): string | undefined {
  if (!settings) return undefined;
  let place = 4;
  /** Goes past the number of a description and its length, which has a bit in each byte that says whether there is more of it. */
  const enter = (tag: number) => {
    if (settings[place++] !== tag) return false;
    while ((settings[place++] ?? 0) & 0x80);
    return true;
  };
  if (!enter(3)) return undefined;
  place += 3;
  if (!enter(4)) return undefined;
  const type = settings[place];
  place += 13;
  if (type === undefined || !enter(5) || settings[place] === undefined) return undefined;
  return `mp4a.${hex(type)}.${settings[place]! >> 3}`;
}
