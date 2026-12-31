import { createMixer, priorities, type Mixer, type Priority, type Speaker, type Track } from "./mixer.ts";

/** How far ahead of what is heard a sound begins, in seconds, so that a piece that comes a little late is no gap. */
const lead = 0.1;
/** In seconds. How long a volume takes to change, and how long it waits before it becomes louder again, so that it does not go up and down between two sentences. */
const fade = 0.2;
const restore = 0.3;

interface Output {
  readonly context: AudioContext;
  readonly volumes: Record<Priority, GainNode>;
  /** How each volume changes, or changed last. */
  readonly changes: Partial<Record<Priority, Change>>;
  /** How many tracks use it. It rests when there are none. */
  users: number;
}

/** Between two moments, in the time of the context. */
interface Change {
  readonly from: number;
  readonly to: number;
  readonly start: number;
}
/** What `value` of a gain says is an old one after nothing has been played through it for a while, so it is calculated. */
const volumeAt = ({ from, to, start }: Change, time: number) => from + (to - from) * Math.max(0, Math.min(1, (time - start) / fade));

/** Plays with `AudioContext`. There is one for each sample rate, since the pieces would otherwise be converted one by one, which is heard as clicks between them. */
function createSpeaker(): Speaker {
  const outputs = new Map<number, Output>();
  const volumes: Record<Priority, number> = { audio: 1, announcement: 1, alarm: 1 };

  function outputFor(sampleRate: number): Output {
    const existing = outputs.get(sampleRate);
    if (existing) return existing;
    const context = new AudioContext({ sampleRate });
    const gainFor = (priority: Priority) => {
      const gain = new GainNode(context, { gain: volumes[priority] });
      gain.connect(context.destination);
      return gain;
    };
    const made: Output = { context, volumes: Object.fromEntries(priorities.map((priority) => [priority, gainFor(priority)])) as Record<Priority, GainNode>, changes: {}, users: 0 };
    outputs.set(sampleRate, made);
    return made;
  }

  // Some browsers let a page play only what was begun while the user touched it.
  const wake = () => outputs.forEach(({ context, users }) => users > 0 && void context.resume());
  addEventListener("pointerdown", wake);
  addEventListener("keydown", wake);

  return {
    canPlay: () => navigator.userActivation?.hasBeenActive ?? true,
    setVolume(priority, volume) {
      const before = volumes[priority];
      volumes[priority] = volume;
      for (const { context, volumes: gains, changes } of outputs.values()) {
        const { gain } = gains[priority];
        const last = changes[priority];
        const value = last ? volumeAt(last, context.currentTime) : before;
        const start = context.currentTime + (volume > before ? restore : 0);
        changes[priority] = { from: value, to: volume, start };
        gain.cancelScheduledValues(context.currentTime);
        gain.setValueAtTime(value, context.currentTime);
        gain.setValueAtTime(value, start);
        gain.linearRampToValueAtTime(volume, start + fade);
      }
    },
    begin(priority, { sampleRate, channels }): Track {
      const output = outputFor(sampleRate);
      const { context } = output;
      output.users++;
      void context.resume();
      const sources = new Set<AudioBufferSourceNode>();
      let next = 0;
      /** The part of a frame that a piece ended with. */
      let left: Uint8Array = new Uint8Array();
      let isOver = false;
      let tellHeard: (() => void) | undefined;

      function leave() {
        if (isOver) return;
        isOver = true;
        if (--output.users === 0) void context.suspend();
      }
      function checkHeard() {
        if (!tellHeard || sources.size > 0 || isOver) return;
        leave();
        tellHeard();
      }
      return {
        add(piece) {
          if (isOver) return;
          const all = left.length === 0 ? piece : joinedPieces([left, piece]);
          const frames = Math.floor(all.length / (2 * channels));
          left = all.slice(frames * 2 * channels);
          if (frames === 0) return;
          const samples = new Int16Array(all.slice(0, frames * 2 * channels).buffer);
          const buffer = context.createBuffer(channels, frames, sampleRate);
          for (let channel = 0; channel < channels; channel++) {
            const values = buffer.getChannelData(channel);
            for (let frame = 0; frame < frames; frame++) values[frame] = samples[frame * channels + channel]! / 32768;
          }
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(output.volumes[priority]);
          if (next < context.currentTime) next = context.currentTime + lead;
          source.start(next);
          next += buffer.duration;
          sources.add(source);
          source.onended = () => {
            sources.delete(source);
            checkHeard();
          };
        },
        end(heard) {
          tellHeard = heard;
          checkHeard();
        },
        stop() {
          for (const source of sources) source.stop();
          leave();
        },
      };
    },
  };
}

/** All of some pieces, one after the other. */
export function joinedPieces(pieces: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(pieces.reduce((length, piece) => length + piece.length, 0));
  let place = 0;
  for (const piece of pieces) {
    all.set(piece, place);
    place += piece.length;
  }
  return all;
}

/** Each plugin has its own copy of this code, and all of them play through the same mixer. */
const place = Symbol.for("f1.audio-mixer");

/** The mixer of the page, which is made when it is needed the first time. What another tab of the browser plays is not mixed with it. */
export function pageMixer(): Mixer {
  const shared = globalThis as { [place]?: Mixer };
  return (shared[place] ??= createMixer(createSpeaker()));
}
