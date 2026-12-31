import { mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { F1Error, nameFrom, type Client, type IncomingStream, type LiveObject } from "@f1/sdk";
import { audioFile, largestFile, playedFormat } from "../types/index.ts";
import type { Decoder } from "./decoder.ts";
import type { MakeId } from "./ids.ts";
import { openWav } from "./wav.ts";

/** What a file is called at its end, for those that can be uploaded. Browsers and ffmpeg call some of them by several names. */
const knownFormats = ["wav", "mp3", "flac", "ogg", "oga", "opus", "m4a", "aac", "webm"];
/** In milliseconds. How long an upload may take. */
const keptUpload = 10 * 60_000;
const bytesPerSecond = playedFormat.sampleRate * playedFormat.channels * 2;

/** The uploaded audio files. Each has an object, and its content is in a folder that is in the backup. Get them from `startFiles`. */
export interface Files {
  /** Returns the ID that the content is to be sent with. */
  upload(fileName: string, bytes: number): string;
  receive(stream: IncomingStream): void;
  /** Waits for the content, and returns the ID of the new file. */
  save(upload: string): Promise<string>;
  /** Where the content of a file is, by the ID of its object. Fails when there is none. */
  find(id: string): Promise<{ readonly path: string; readonly isWav: boolean }>;
}

interface Upload {
  readonly name: string;
  readonly format: string;
  readonly bytes: number;
  readonly arrived: PromiseWithResolvers<Uint8Array[]>;
  isTaken: boolean;
}

/** `folder` is that of the plugin. F1 has what is in `backed-up` in every backup. */
export async function startFiles(f1: Client, folder: string, decoder: Decoder, makeId: MakeId, saved: ReadonlyMap<string, LiveObject>): Promise<Files> {
  const place = join(folder, "backed-up");
  const uploading = join(folder, "uploads");
  // What was not finished the last time.
  await rm(uploading, { recursive: true, force: true });
  await Promise.all([place, uploading].map((each) => mkdir(each, { recursive: true })));
  const formats = new Map<string, string>();
  const uploads = new Map<string, Upload>();
  const missing = "The content of the file is not there any more. Upload it again";
  const pathOf = (id: string, format: string) => join(place, `${id.slice(id.indexOf("/") + 1)}.${format}`);

  async function start(id: string, name: string, facts: { format: string; bytes: number; seconds?: number | undefined }) {
    formats.set(id, facts.format);
    const isThere = await Bun.file(pathOf(id, facts.format)).exists();
    const object = f1.announce(id, {
      type: [audioFile],
      name,
      persist: true,
      outputs: { format: { value: facts.format }, bytes: { value: facts.bytes }, ...(facts.seconds !== undefined && { seconds: { value: facts.seconds } }), error: { value: isThere ? [] : [missing] } },
      onCall: {
        rename({ name: given }) {
          object.patch({ name: nameFrom(given, "An audio file") });
        },
        async remove() {
          await rm(pathOf(id, facts.format), { force: true });
          formats.delete(id);
          makeId.free(id);
          object.remove();
        },
      },
    });
  }

  /** How long a file is. It is not known for one that needs a decoder that is not there. */
  async function secondsOf(path: string, format: string): Promise<number | undefined> {
    if (format === "wav") return openWav(await Bun.file(path).bytes()).seconds;
    if (!decoder.isThere()) return undefined;
    let length = 0;
    try {
      for await (const data of decoder.decode({ file: path }, new AbortController().signal)) length += data.length;
    } catch (error) {
      throw new F1Error("invalid", `The file cannot be played: ${error instanceof Error ? error.message : String(error)}`);
    }
    return length / bytesPerSecond;
  }

  for (const [id, { name = id, outputs }] of saved) {
    const value = (output: string) => outputs[output]?.value;
    await start(id, name, { format: String(value("format")), bytes: Number(value("bytes")), seconds: value("seconds") as number | undefined });
  }

  return {
    upload(fileName, bytes) {
      const [, name, format] = /^(.+)\.([^.]+)$/.exec(fileName.trim()) ?? [];
      if (!name || !knownFormats.includes(format!.toLowerCase())) throw new F1Error("invalid", `"${fileName}" is not an audio file that can be played. These can: ${knownFormats.join(", ")}`);
      if (!(bytes > 0)) throw new F1Error("invalid", "The file is empty");
      if (bytes > largestFile) throw new F1Error("invalid", `The file is larger than ${largestFile / 1024 / 1024} MB`);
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
        const seconds = await secondsOf(path, upload.format);
        if (seconds === 0) throw new F1Error("invalid", "There is no audio in the file");
        const id = makeId("file", upload.name);
        try {
          await rename(path, pathOf(id, upload.format));
        } catch (error) {
          makeId.free(id);
          throw error;
        }
        await start(id, upload.name, { format: upload.format, bytes: upload.bytes, seconds });
        return `${f1.name}/${id}`;
      } finally {
        uploads.delete(uploadId);
        await rm(path, { force: true });
      }
    },
    async find(given) {
      const id = given.slice(f1.name.length + 1);
      const format = formats.get(id);
      if (!format || !given.startsWith(`${f1.name}/`)) throw new Error("The audio file is not there any more. Choose another one");
      const path = pathOf(id, format);
      if (!(await Bun.file(path).exists())) throw new Error(missing);
      return { path, isWav: format === "wav" };
    },
  };
}
