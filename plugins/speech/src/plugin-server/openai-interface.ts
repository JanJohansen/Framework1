import { F1Error } from "@f1/sdk";
import { describedModel, modelsFor, type ModelTask } from "../types/catalog.ts";
import { messageOf, type Models } from "./models.ts";
import { createResampler, isPlainWav, joined, readWav, wavHeader, type Sound } from "./sound.ts";
import type { Voices } from "./voices.ts";

/* The interface that OpenAI has for speech, so that other programs can use the models, and another F1 too. What it has is in `docs/design/speech-interface.md`. */

/** What OpenAI sends as `pcm` always has this sample rate, and says it nowhere. */
const pcmRate = 24000;
const contentTypes = { mp3: "audio/mpeg", wav: "audio/wav", flac: "audio/flac", pcm: "audio/pcm" } as const;
type SoundFormat = keyof typeof contentTypes;

/** Something that was asked for and is not done, with the status of HTTP that says so. */
class Refusal extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface OpenAiInterfaceOptions {
  readonly models: Models;
  readonly voices: Voices;
}

/** Answers a request whose path begins with `/v1/`. What goes wrong is answered too, as OpenAI does it, so this never fails. The key has been checked already. */
export async function answerAsOpenAi(request: Request, options: OpenAiInterfaceOptions): Promise<Response> {
  const { pathname } = new URL(request.url);
  try {
    if (request.method === "GET" && pathname === "/v1/models") return listModels(options);
    if (request.method === "POST" && pathname === "/v1/audio/speech") return await speak(request, options);
    if (request.method === "POST" && pathname === "/v1/audio/transcriptions") return await transcribe(request, options);
    throw new Refusal(404, `There is no ${request.method} ${pathname} here. There are /v1/models, /v1/audio/speech and /v1/audio/transcriptions`);
  } catch (error) {
    return errorResponse(statusOf(error), messageOf(error));
  }
}

/** An error in the form that OpenAI gives it, which other programs know how to show. */
export const errorResponse = (status: number, message: string): Response =>
  Response.json({ error: { message, type: status < 500 ? "invalid_request_error" : "server_error", param: null, code: null } }, { status });

function statusOf(error: unknown): number {
  if (error instanceof Refusal) return error.status;
  if (error instanceof F1Error) return { "not-found": 404, invalid: 400 }[error.code as string] ?? 500;
  return 500;
}

const usable = (models: Models, task: ModelTask) => modelsFor(task).filter(({ id }) => models.canUse(id));

function listModels({ models }: OpenAiInterfaceOptions): Response {
  const data = [...usable(models, "hear"), ...usable(models, "speak")].map(({ id, title, task }) => ({ id, object: "model", created: 0, owned_by: "f1", name: title, task }));
  return Response.json({ object: "list", data });
}

/** Many programs begin with the names of OpenAI's own models, so it is told which there are instead. */
function requiredModel(models: Models, given: unknown, task: ModelTask): string {
  const known = usable(models, task).map(({ id }) => id);
  if (typeof given === "string" && known.includes(given)) return given;
  const title = typeof given === "string" && describedModel(given)?.task === task ? "is not installed" : "is not a model for this";
  throw new Refusal(404, `"${String(given ?? "")}" ${title}. ${known.length > 0 ? `There is ${known.join(", ")}` : "None is installed"}`);
}

async function speak(request: Request, { models, voices }: OpenAiInterfaceOptions): Promise<Response> {
  const given = (await request.json().catch(() => {
    throw new Refusal(400, "The request is not JSON");
  })) as Record<string, unknown>;
  const { input, voice, instructions, response_format: format = "mp3", speed = 1, stream_format: streamFormat = "audio", language } = given ?? {};
  if (typeof input !== "string" || input.trim() === "") throw new Refusal(400, "The text is missing. It is given as input");
  if (typeof format !== "string" || !Object.hasOwn(contentTypes, format)) throw new Refusal(400, `The response_format can be mp3, wav, flac and pcm, and not ${String(format)}`);
  if (speed !== 1) throw new Refusal(400, "The speed can only be 1, since the models have no such setting");
  if (streamFormat !== "audio") throw new Refusal(400, "The stream_format can only be audio");
  if (language !== undefined && typeof language !== "string") throw new Refusal(400, "The language is a text, such as en");
  if (instructions !== undefined && instructions !== null && typeof instructions !== "string") throw new Refusal(400, "The instructions are a text");
  const model = requiredModel(models, given.model, "speak");

  const control = new AbortController();
  request.signal.addEventListener("abort", () => control.abort(new Error("Nothing receives the audio")), { once: true });
  const pieces = models.speak({ text: input, model, ...(instructions && { style: instructions }), ...(language && { language }) }, control.signal, recordingOf(voices, voice));
  // What is wrong with the model is known when the first sound should come, and can still be told then.
  const first = await pieces.next();
  if (first.done) throw new Error("The model returned no audio");
  const headers = { "content-type": contentTypes[format as SoundFormat] };
  if (format === "mp3" || format === "flac") {
    const all = [first.value.data];
    for await (const { data } of pieces) all.push(data);
    return new Response(await models.encode(model, { data: joined(all), sampleRate: first.value.sampleRate }, format), { headers });
  }
  const { sampleRate } = first.value;
  const change = format === "pcm" ? createResampler(sampleRate, pcmRate) : (data: Uint8Array) => data;
  const body = new ReadableStream<Uint8Array>({
    start(out) {
      // Nobody knows yet how long it becomes.
      if (format === "wav") out.enqueue(wavHeader(sampleRate));
      out.enqueue(change(first.value.data));
    },
    async pull(out) {
      const next = await pieces.next().catch((error: unknown) => void out.error(error));
      if (next?.done) out.close();
      else if (next) out.enqueue(change(next.value.data));
    },
    cancel: () => control.abort(new Error("Nothing receives the audio")),
  });
  return new Response(body, { headers });
}

/** A voice is given by its ID, such as `anna`, or as `{ id }`. Without one, or with `default`, the model uses its own. */
function recordingOf(voices: Voices, given: unknown) {
  const id = typeof given === "object" && given !== null ? (given as { id?: unknown }).id : given;
  if (id === undefined || id === "" || id === "default") return undefined;
  const known = voices.shared().map((voice) => voiceName(voice.id));
  if (typeof id !== "string" || !known.includes(id)) throw new Refusal(404, `There is no voice "${String(id)}". There is ${["default", ...known].join(", ")}`);
  return voices.recordingOf(`voice/${id}`);
}
/** What a voice is called in this interface, from its ID in the plugin, such as `voice/anna`. */
export const voiceName = (id: string): string => id.replace(/^voice\//, "");

async function transcribe(request: Request, { models }: OpenAiInterfaceOptions): Promise<Response> {
  const form = await request.formData().catch(() => {
    throw new Refusal(400, "The request is not a form with a file");
  });
  const file = form.get("file") as unknown;
  if (!(file instanceof Blob)) throw new Refusal(400, "The audio is missing. Send it as file");
  const format = form.get("response_format") ?? "json";
  if (format !== "json" && format !== "text") throw new Refusal(400, `The response_format can be json and text, and not ${String(format)}`);
  if (form.get("stream") === "true") throw new Refusal(400, "The text comes when all has been heard, so stream cannot be true");
  const model = requiredModel(models, form.get("model"), "hear");
  const text = await models.hear(model, await soundIn(models, model, await file.bytes()));
  return format === "text" ? new Response(text) : Response.json({ text });
}

async function soundIn(models: Models, model: string, file: Uint8Array): Promise<Sound> {
  if (isPlainWav(file)) return readWav(file);
  return models.decode(model, file).catch((error: unknown) => {
    throw new Refusal(400, `The file cannot be read. It can be WAV, MP3, FLAC or Ogg. ${messageOf(error)}`);
  });
}
