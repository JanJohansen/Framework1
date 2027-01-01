import { mkdir, readdir, realpath, rename, rm, stat } from "node:fs/promises";
import { extname, isAbsolute, join, relative, sep } from "node:path";
import { F1Error, nameFrom, type IncomingStream } from "@f1/sdk";
import { largestFile, musicStart, playedFormat, soundsStart } from "../types/index.ts";
import type { Decoder } from "./decoder.ts";
import { openWav } from "./wav.ts";

/** What a file is called at its end, for those that can be played. Browsers and ffmpeg call some of them by several names. */
const knownFormats = ["wav", "mp3", "flac", "ogg", "oga", "opus", "m4a", "aac", "webm"];
/** In milliseconds. How long an upload may take. */
const keptUpload = 10 * 60_000;
/** How many files of the music folder are listed. Each page gets all of them. */
const mostMusic = 5000;
const bytesPerSecond = playedFormat.sampleRate * playedFormat.channels * 2;
const gone = "The audio file is not there any more. Choose another one";

/** An uploaded file, as the page lists it. */
export interface Sound {
  readonly source: string;
  readonly name: string;
  readonly format: string;
  readonly bytes: number;
  /** `null` until it is known. */
  readonly seconds: number | null;
}

/**
 * The audio files: those that are uploaded, in a folder that is in the backups, and those in the music folder, which are only read. Each has a source, such as `sounds/Doorbell.wav` or
 * `music/Jazz/Evening.flac`. Get them from `startFiles`.
 */
export interface Files {
  sounds(): readonly Sound[];
  /** Returns the ID that the content is to be sent with. */
  upload(fileName: string, bytes: number): string;
  receive(stream: IncomingStream): void;
  /** Waits for the content, and returns the source of the new file. */
  save(upload: string): Promise<string>;
  /** Returns the new source. */
  rename(source: string, name: string): Promise<string>;
  remove(source: string): Promise<void>;
  /** Chooses the music folder, or none with an empty text. Returns where it is. Fails when there is no such folder. */
  useMusicFolder(path: string): Promise<string>;
  music(): Promise<string[]>;
  /** The sources in a folder, such as `music/Jazz/`, and in its subfolders. An empty text gives all of them. */
  inFolder(folder: string): Promise<string[]>;
  /** Where a file is. Fails when there is none. */
  find(source: string): Promise<{ readonly path: string; readonly format: string; readonly bytes: number }>;
}

interface Upload {
  readonly name: string;
  readonly format: string;
  readonly bytes: number;
  readonly arrived: PromiseWithResolvers<Uint8Array[]>;
  isTaken: boolean;
}

const formatOf = (path: string) => extname(path).slice(1).toLowerCase();
export const isAudio = (path: string) => knownFormats.includes(formatOf(path));
/** As people count, so that "Track 10" comes after "Track 2". */
const byName = (first: string, second: string) => first.localeCompare(second, undefined, { numeric: true });
const nameOf = (fileName: string) => fileName.slice(0, -extname(fileName).length);

/** `folder` is that of the plugin. F1 has what is in `backed-up` in every backup. `changed` is called when `sounds` gives something else. */
export async function startFiles(folder: string, decoder: Decoder, changed: () => void): Promise<Files> {
  const place = join(folder, "backed-up");
  const uploading = join(folder, "uploads");
  // What was not finished the last time.
  await rm(uploading, { recursive: true, force: true });
  await Promise.all([place, uploading].map((each) => mkdir(each, { recursive: true })));
  /** By the name of the file. */
  const uploaded = new Map<string, Sound>();
  const uploads = new Map<string, Upload>();
  let musicFolder = "";

  const soundFrom = (fileName: string, bytes: number, seconds: number | null = null): Sound => ({ source: soundsStart + fileName, name: nameOf(fileName), format: formatOf(fileName), bytes, seconds });
  const sorted = () => [...uploaded.values()].sort((first, second) => byName(first.name, second.name));
  /** The name of a file in Sounds. Only what is known is found, so nothing in a source can lead out of the folder. */
  function fileOf(source: string): string {
    const fileName = source.slice(soundsStart.length);
    if (!source.startsWith(soundsStart) || !uploaded.has(fileName)) throw new F1Error("not-found", gone);
    return fileName;
  }

  /** A name that no other file has, and that every computer accepts. Some do not see a difference between upper and lower case. `own` is the file that gets the name. */
  function freeFileName(wanted: string, format: string, own?: string): string {
    const allowed = wanted.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "");
    const start = allowed === "" || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(allowed) ? `Audio ${allowed}`.trim() : allowed;
    const taken = new Set([...uploaded.keys()].filter((each) => each !== own).map((each) => each.toLowerCase()));
    for (let number = 1; ; number++) {
      const fileName = `${number === 1 ? start : `${start} ${number}`}.${format}`;
      if (!taken.has(fileName.toLowerCase())) return fileName;
    }
  }

  /** How long a file is. It is not known for one that needs a decoder that is not there. */
  async function secondsOf(path: string): Promise<number | undefined> {
    if (formatOf(path) === "wav") return openWav(await Bun.file(path).bytes()).seconds;
    if (!decoder.isThere()) return undefined;
    let length = 0;
    try {
      for await (const data of decoder.decode({ file: path }, new AbortController().signal)) length += data.length;
    } catch (error) {
      throw new F1Error("invalid", `The file cannot be played: ${error instanceof Error ? error.message : String(error)}`);
    }
    return length / bytesPerSecond;
  }

  for (const entry of await readdir(place, { withFileTypes: true })) if (entry.isFile() && isAudio(entry.name)) uploaded.set(entry.name, soundFrom(entry.name, (await stat(join(place, entry.name))).size));
  /** One after the other, while everything else goes on, since a file must be decoded for it. */
  async function findLengths() {
    for (const fileName of [...uploaded.keys()]) {
      const seconds = await secondsOf(join(place, fileName)).catch(() => undefined);
      const sound = uploaded.get(fileName);
      if (seconds === undefined || !sound) continue;
      uploaded.set(fileName, { ...sound, seconds });
      changed();
    }
  }
  void findLengths();

  async function music(): Promise<string[]> {
    if (musicFolder === "") return [];
    const found: string[] = [];
    /** A link to another folder is not followed, and what cannot be read is left out. */
    async function look(inside: string) {
      const entries = await readdir(join(musicFolder, inside), { withFileTypes: true }).catch(() => []);
      for (const entry of entries.sort((first, second) => byName(first.name, second.name))) {
        if (found.length >= mostMusic) return;
        if (entry.name.startsWith(".")) continue;
        const path = inside === "" ? entry.name : `${inside}/${entry.name}`;
        if (entry.isDirectory()) await look(path);
        else if (entry.isFile() && isAudio(entry.name)) found.push(musicStart + path);
      }
    }
    await look("");
    return found;
  }

  return {
    sounds: sorted,
    upload(fileName, bytes) {
      const [, name, format] = /^(.+)\.([^.]+)$/.exec(fileName.trim()) ?? [];
      if (!name || !isAudio(fileName.trim())) throw new F1Error("invalid", `"${fileName}" is not an audio file that can be played. These can: ${knownFormats.join(", ")}`);
      if (!(bytes > 0)) throw new F1Error("invalid", "The file is empty");
      if (bytes > largestFile) throw new F1Error("invalid", `The file is larger than ${largestFile / 1024 / 1024} MB. Put it in the music folder instead`);
      const id = crypto.randomUUID();
      const upload: Upload = { name: nameFrom(name.slice(0, 80), "An audio file"), format: format!.toLowerCase(), bytes, arrived: Promise.withResolvers(), isTaken: false };
      // Whoever waits for it is told, but perhaps nobody does.
      upload.arrived.promise.catch(() => {});
      uploads.set(id, upload);
      setTimeout(() => {
        uploads.delete(id);
        upload.arrived.reject(new F1Error("offline", "The file did not arrive in time"));
      }, keptUpload).unref();
      return id;
    },
    receive(stream) {
      const upload = uploads.get(String(stream.format.upload));
      if (!upload || upload.isTaken) throw new F1Error("not-allowed", "The upload must be asked for first");
      upload.isTaken = true;
      const pieces: Uint8Array[] = [];
      let bytes = 0;
      stream.onPiece(({ data, isEnd }) => {
        pieces.push(data);
        bytes += data.length;
        if (bytes === upload.bytes && isEnd) upload.arrived.resolve(pieces);
        if (isEnd || bytes > upload.bytes) stream.close();
      });
      stream.onClosed(() => upload.arrived.reject(new F1Error("offline", "The file did not arrive completely")));
    },
    async save(uploadId) {
      const upload = uploads.get(uploadId);
      if (!upload) throw new F1Error("not-found", "There is no such upload");
      const path = join(uploading, `${uploadId}.${upload.format}`);
      try {
        await Bun.write(path, new Blob((await upload.arrived.promise) as Uint8Array<ArrayBuffer>[]));
        const seconds = await secondsOf(path);
        if (seconds === 0) throw new F1Error("invalid", "There is no audio in the file");
        const fileName = freeFileName(upload.name, upload.format);
        const sound = soundFrom(fileName, upload.bytes, seconds);
        // Before it is there, so that no other upload gets the same name meanwhile.
        uploaded.set(fileName, sound);
        try {
          await rename(path, join(place, fileName));
        } catch (error) {
          uploaded.delete(fileName);
          throw error;
        }
        changed();
        return sound.source;
      } finally {
        uploads.delete(uploadId);
        await rm(path, { force: true });
      }
    },
    async rename(source, given) {
      const before = fileOf(source);
      const sound = uploaded.get(before)!;
      const now = freeFileName(nameFrom(given, "An audio file"), sound.format, before);
      if (now === before) return source;
      uploaded.set(now, soundFrom(now, sound.bytes, sound.seconds));
      try {
        await rename(join(place, before), join(place, now));
      } catch (error) {
        uploaded.delete(now);
        throw error;
      }
      uploaded.delete(before);
      changed();
      return soundsStart + now;
    },
    async remove(source) {
      const fileName = fileOf(source);
      await rm(join(place, fileName), { force: true });
      uploaded.delete(fileName);
      changed();
    },
    async useMusicFolder(path) {
      musicFolder = "";
      const wanted = path.trim();
      if (wanted === "") return "";
      if (!isAbsolute(wanted)) throw new Error("Write the whole path of the music folder, such as D:\\Music or /music");
      const isFolder = await stat(wanted).then((found) => found.isDirectory(), () => false);
      if (!isFolder) throw new Error(`There is no folder "${wanted}" on the computer that F1 runs on`);
      return (musicFolder = await realpath(wanted));
    },
    music,
    async inFolder(folder) {
      const all = [...sorted().map(({ source }) => source), ...(folder.startsWith(soundsStart) ? [] : await music())];
      return all.filter((source) => source.startsWith(folder));
    },
    async find(source) {
      if (!source.startsWith(musicStart)) {
        const fileName = fileOf(source);
        const path = join(place, fileName);
        if (!(await Bun.file(path).exists())) throw new Error(gone);
        return { path, format: formatOf(fileName), bytes: uploaded.get(fileName)!.bytes };
      }
      // Anybody can write a source, so what it leads to must be in the folder, also when a part of it is a link.
      const path = musicFolder === "" ? undefined : await realpath(join(musicFolder, source.slice(musicStart.length))).catch(() => undefined);
      const inside = path && relative(musicFolder, path);
      if (!path || !inside || isAbsolute(inside) || inside.split(sep)[0] === ".." || !isAudio(path)) throw new Error(gone);
      const { size } = await stat(path);
      return { path, format: formatOf(path), bytes: size };
    },
  };
}
