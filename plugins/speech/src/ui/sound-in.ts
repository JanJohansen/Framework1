/** Sound that comes into the page, from the microphone or from a file, as samples of 16 bits in one channel. */

/** What a model gets, and what is saved. */
export interface RecordedSound {
  readonly data: Uint8Array;
  readonly sampleRate: number;
}

/** What everything is recorded and decoded as, which the browser converts to by itself. */
export const recordedRate = 48000;

export interface Microphone {
  /** Lets go of the microphone. Finished when the last sound has been given. */
  stop(): Promise<void>;
}

export interface MicrophoneOptions {
  /** Called about 20 times in a second. */
  onSound(data: Uint8Array): void;
  /** For a voice, which is to sound as it does. The browser otherwise removes echo and noise, which is best for speech that is to be understood. */
  isUnchanged?: boolean;
}

/** Runs beside the page, and collects the 128 samples that it gets at a time into larger pieces. */
const recorder = `registerProcessor("f1-recorder", class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(2400);
    this.count = 0;
    this.port.onmessage = () => { this.tell(); this.port.postMessage("ended"); };
  }
  tell() {
    if (this.count > 0) this.port.postMessage(this.samples.slice(0, this.count));
    this.count = 0;
  }
  process([input]) {
    for (const sample of input[0] ?? []) {
      this.samples[this.count++] = sample;
      if (this.count === this.samples.length) this.tell();
    }
    return true;
  }
});`;

/** Asks the user for the microphone, if they have not said yes before. Finished when it is recording. Fails with a text for the user. */
export async function openMicrophone({ onSound, isUnchanged = false }: MicrophoneOptions): Promise<Microphone> {
  if (!globalThis.isSecureContext || !navigator.mediaDevices) throw new Error("The browser gives the microphone only to a page with HTTPS, or on the computer that F1 runs on");
  const source = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: !isUnchanged, noiseSuppression: !isUnchanged, autoGainControl: !isUnchanged } }).catch((error: unknown) => {
    throw new Error(microphoneProblem(error));
  });
  const context = new AudioContext({ sampleRate: recordedRate });
  const letGo = () => {
    for (const track of source.getTracks()) track.stop();
    void context.close();
  };
  try {
    const address = URL.createObjectURL(new Blob([recorder], { type: "text/javascript" }));
    await context.audioWorklet.addModule(address).finally(() => URL.revokeObjectURL(address));
    const node = new AudioWorkletNode(context, "f1-recorder", { numberOfOutputs: 0 });
    const ended = Promise.withResolvers<void>();
    node.port.onmessage = ({ data }: MessageEvent<Float32Array | "ended">) => (data === "ended" ? ended.resolve() : onSound(toSamples(data)));
    context.createMediaStreamSource(source).connect(node);
    await context.resume();
    return {
      async stop() {
        node.port.postMessage("stop");
        await ended.promise;
        letGo();
      },
    };
  } catch (error) {
    letGo();
    throw error;
  }
}

function microphoneProblem(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError") return "The browser may not use the microphone. Allow it in the settings of the browser for this page";
  if (name === "NotFoundError") return "The browser found no microphone";
  if (name === "NotReadableError") return "The microphone cannot be used right now. Another program may have it";
  return `The microphone cannot be used: ${error instanceof Error ? error.message : String(error)}`;
}

/** Any file that the browser can play, also a video with sound. */
export async function readSoundFile(file: File): Promise<RecordedSound> {
  const decoded = await new OfflineAudioContext(1, 1, recordedRate).decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw new Error(`The browser found no sound that it knows in ${file.name}`);
  });
  const mixed = new Float32Array(decoded.length);
  for (let channel = 0; channel < decoded.numberOfChannels; channel++) decoded.getChannelData(channel).forEach((sample, place) => (mixed[place]! += sample / decoded.numberOfChannels));
  return { data: toSamples(mixed), sampleRate: recordedRate };
}

/** From what browsers use, which is from -1 to 1. */
export function toSamples(sound: Float32Array): Uint8Array {
  const samples = new Int16Array(sound.length);
  sound.forEach((sample, place) => (samples[place] = Math.round(Math.max(-1, Math.min(1, sample)) * 32767)));
  return new Uint8Array(samples.buffer);
}

/** How loud a piece is, from 0 to 1, as people hear it. Speech is around the middle. */
export function loudnessOf(data: Uint8Array): number {
  const samples = new Int16Array(data.buffer, data.byteOffset, data.length >> 1);
  if (samples.length === 0) return 0;
  const power = Math.sqrt(samples.reduce((sum, sample) => sum + (sample / 32768) ** 2, 0) / samples.length);
  return power === 0 ? 0 : Math.max(0, Math.min(1, 1 + Math.log10(power) / 3));
}

export function joinedPieces(pieces: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(pieces.reduce((length, piece) => length + piece.length, 0));
  let place = 0;
  for (const piece of pieces) {
    all.set(piece, place);
    place += piece.length;
  }
  return all;
}
