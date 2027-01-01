import { playedFormat } from "../types/index.ts";

/** What is decoded: an uploaded file, by its path, or what an address gives. */
export type DecodedSource = { readonly file: string } | { readonly address: string };

/** Turns audio of other formats than WAV into the format that a player gives. In daily use it is ffmpeg, from `createFfmpeg`, and in a test it is made up. */
export interface Decoder {
  isThere(): boolean;
  /** Decodes no faster than it is read. Fails with the reason when it cannot be decoded. */
  decode(source: DecodedSource, signal: AbortSignal): AsyncIterable<Uint8Array>;
}

export const noDecoder = "ffmpeg is not installed on the computer that Framework1 runs on. Without it, only WAV files up to 50 MB are played";

/** In microseconds. An address that gives nothing for so long has been interrupted. */
const longestSilence = 15_000_000;
/** What ffmpeg may read. A file that seems to be music could otherwise be a list that leads to other files of the computer. */
const allowedFormats = "mp3,flac,ogg,mov,mp4,m4a,aac,matroska,webm,wav";
/** The environment has the secret of the plugin, and perhaps those of others, so ffmpeg only gets what it needs. */
const neededVariables = /^(path|systemroot|temp|tmp|home|https?_proxy|no_proxy)$/i;

export function createFfmpeg(find: () => string | null = () => Bun.which("ffmpeg")): Decoder {
  return {
    isThere: () => find() !== null,
    async *decode(source, signal) {
      const program = find();
      if (!program) throw new Error(noDecoder);
      const input = "file" in source ? ["-protocol_whitelist", "file,pipe", "-format_whitelist", allowedFormats, "-i", `file:${source.file}`] : ["-protocol_whitelist", "http,https,httpproxy,tcp,tls,crypto", "-rw_timeout", String(longestSilence), "-i", source.address];
      const ffmpeg = Bun.spawn([program, "-nostdin", "-hide_banner", "-loglevel", "error", ...input, "-vn", "-f", "s16le", "-ar", String(playedFormat.sampleRate), "-ac", String(playedFormat.channels), "pipe:1"], {
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe",
        windowsHide: true,
        env: Object.fromEntries(Object.entries(process.env).filter(([name]) => neededVariables.test(name))),
      });
      const problem = new Response(ffmpeg.stderr).text();
      const end = () => ffmpeg.kill();
      signal.addEventListener("abort", end);
      try {
        if (signal.aborted) return;
        yield* ffmpeg.stdout as unknown as AsyncIterable<Uint8Array>;
        if ((await ffmpeg.exited) !== 0 && !signal.aborted) throw new Error((await problem).trim().split(/\r?\n/).at(-1) || "ffmpeg could not decode it");
      } finally {
        // Also when whoever reads it does not want more.
        signal.removeEventListener("abort", end);
        end();
      }
    },
  };
}
