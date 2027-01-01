import { F1Error, nameFrom, type Client, type LiveObject, type OutgoingStream } from "@f1/sdk";
import { audioPlayer, isUrl, largestFile } from "../types/index.ts";
import { checkedAddress, findAddress } from "./addresses.ts";
import { noDecoder, type Decoder } from "./decoder.ts";
import type { Files } from "./files.ts";
import type { MakeId } from "./ids.ts";
import { createPlaying, type Clock, type PlayedSource } from "./playing.ts";
import { openWav } from "./wav.ts";

/** The players. Get them from `startPlayers`. */
export interface Players {
  /** Returns the ID of the new player. */
  make(name: string): string;
  /** A file has another source now. */
  replaceSource(before: string, now: string): void;
  stop(): void;
}

export interface PlayersOptions {
  readonly f1: Client;
  readonly files: Files;
  readonly decoder: Decoder;
  readonly clock: Clock;
  readonly retryTimes: readonly number[];
  readonly makeId: MakeId;
  readonly saved: ReadonlyMap<string, LiveObject>;
  /** What a player plays, from what was saved. */
  savedSource(outputs: LiveObject["outputs"]): string;
}

interface Choice {
  /** Nothing when it is empty. */
  readonly source: string;
  readonly isRepeated: boolean;
}
const outputsOf = ({ source, isRepeated }: Choice) => ({ source: { value: source }, isRepeated: { value: isRepeated } });

export function startPlayers({ f1, files, decoder, clock, retryTimes, makeId, saved, savedSource }: PlayersOptions): Players {
  const all = new Set<() => void>();
  const replacing = new Set<(before: string, now: string) => void>();

  const sourceOf = (source: string): PlayedSource => {
    if (!isUrl(source)) {
      return {
        canComeBack: false,
        async open(signal) {
          if (source === "") throw new Error("Choose an audio file or write a URL first");
          const { path, format, bytes } = await files.find(source);
          // The whole file is read into the memory, so a large one is decoded instead.
          if (format === "wav" && bytes <= largestFile) return { sound: openWav(await Bun.file(path).bytes()).sound(), isEndless: false };
          if (!decoder.isThere()) throw new Error(noDecoder);
          return { sound: decoder.decode({ file: path }, signal), isEndless: false };
        },
      };
    }
    return {
      canComeBack: true,
      async open(signal) {
        const found = await findAddress(source, signal);
        return { sound: decoder.decode({ address: found.address }, signal), isEndless: found.isEndless };
      },
    };
  };

  function start(id: string, name: string, first: Choice) {
    let choice = first;
    const tell = (text: string | undefined): void => object.patch({ outputs: { error: { value: text === undefined ? [] : [text] } } });
    /** Why it cannot be played now. Neither reason is different in a moment, so there is no use in trying again. */
    const problemNow = (source: string) => (!isUrl(source) ? undefined : decoder.isThere() ? problemWith(source) : noDecoder);
    const playing = createPlaying({
      clock,
      retryTimes,
      isRepeated: () => choice.isRepeated,
      playing: (isPlaying) => object.patch({ outputs: { isPlaying: { value: isPlaying } } }),
      waiting: (isWaiting) => object.patch({ outputs: { isWaiting: { value: isWaiting } } }),
      finished: () => object.emit("finished"),
      problem: tell,
    });
    function play(source: string): void {
      const problem = problemNow(source);
      if (problem !== undefined) {
        playing.stop();
        return tell(problem);
      }
      playing.play(sourceOf(source));
    }
    const previews = new Set<OutgoingStream>();
    /** Plays it once for one browser, from its beginning, whatever the player does itself. The stream is closed when it is over. */
    function preview(stream: OutgoingStream): void {
      const problem = problemNow(choice.source);
      // Whoever wants to listen is told why.
      if (problem !== undefined) throw new F1Error("failed", problem);
      const source = sourceOf(choice.source);
      const alone = createPlaying({
        clock,
        retryTimes,
        isRepeated: () => false,
        playing: () => {},
        finished: () => stream.close(),
        problem(text) {
          if (text === undefined) return;
          tell(text);
          stream.close();
        },
      });
      previews.add(stream);
      stream.onClosed(() => {
        previews.delete(stream);
        alone.stop();
      });
      alone.connect(stream);
      tell(undefined);
      // Whoever listens tries again, so an interrupted station is over.
      alone.play({ canComeBack: false, open: async (signal) => ({ ...(await source.open(signal)), isEndless: false }) });
    }
    function change(changes: Partial<Choice>) {
      const before = choice;
      choice = { ...choice, ...changes };
      object.patch({ outputs: outputsOf(choice) });
      // As when somebody chooses another station.
      if (playing.isOn && before.source !== choice.source) play(choice.source);
    }
    const replace = (before: string, now: string) => {
      if (choice.source !== before) return;
      // The content is the same, so what is played goes on.
      choice = { ...choice, source: now };
      object.patch({ outputs: outputsOf(choice) });
    };
    replacing.add(replace);
    const end = () => {
      replacing.delete(replace);
      playing.stop();
      for (const stream of [...previews]) stream.close();
      all.delete(end);
    };
    const object = f1.announce(id, {
      type: [audioPlayer],
      name,
      persist: true,
      outputs: { isPlaying: { value: false }, isWaiting: { value: false }, ...outputsOf(choice) },
      onInput: { source: (source) => change({ source: source.trim() }), isRepeated: (isRepeated) => change({ isRepeated }) },
      onStreamOutput: { audio: playing.connect, _preview: preview },
      onCall: {
        play: () => play(choice.source),
        playSource: ({ source }) => play(source.trim()),
        stop: () => playing.stop(),
        rename({ name: given }) {
          object.patch({ name: nameFrom(given, "A player") });
        },
        remove() {
          end();
          makeId.free(id);
          object.remove();
        },
      },
    });
    all.add(end);
  }

  for (const [id, { name = id, outputs }] of saved) {
    start(id, name, { source: savedSource(outputs), isRepeated: outputs.isRepeated?.value === true });
  }
  return {
    make(given) {
      const name = nameFrom(given, "A player");
      const id = makeId("player", name);
      start(id, name, { source: "", isRepeated: false });
      return `${f1.name}/${id}`;
    },
    replaceSource: (before, now) => replacing.forEach((replace) => replace(before, now)),
    stop: () => [...all].forEach((end) => end()),
  };
}

function problemWith(address: string): string | undefined {
  try {
    checkedAddress(address);
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}
