import { F1Error, nameFrom, type Client, type LiveObject, type OutgoingStream } from "@f1/sdk";
import { audioPlayer } from "../types/index.ts";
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
}

/** What a player plays. The address is used when there is one. */
interface Choice {
  readonly file: string;
  readonly address: string;
  readonly isRepeated: boolean;
}
const outputsOf = ({ file, address, isRepeated }: Choice) => ({ file: { value: file }, address: { value: address }, isRepeated: { value: isRepeated } });

export function startPlayers({ f1, files, decoder, clock, retryTimes, makeId, saved }: PlayersOptions): Players {
  const all = new Set<() => void>();

  const sourceOf = ({ file, address }: Choice): PlayedSource => {
    if (address.trim() === "") {
      return {
        canComeBack: false,
        async open(signal) {
          if (file === "") throw new Error("Choose an audio file or write an address first");
          const { path, isWav } = await files.find(file);
          if (isWav) return { sound: openWav(await Bun.file(path).bytes()).sound(), isEndless: false };
          if (!decoder.isThere()) throw new Error(noDecoder);
          return { sound: decoder.decode({ file: path }, signal), isEndless: false };
        },
      };
    }
    return {
      canComeBack: true,
      async open(signal) {
        const found = await findAddress(address, signal);
        return { sound: decoder.decode({ address: found.address }, signal), isEndless: found.isEndless };
      },
    };
  };

  function start(id: string, name: string, first: Choice) {
    let choice = first;
    const tell = (text: string | undefined): void => object.patch({ outputs: { error: { value: text === undefined ? [] : [text] } } });
    /** Why it cannot be played now. Neither reason is different in a moment, so there is no use in trying again. */
    const problemNow = () => (choice.address.trim() === "" ? undefined : decoder.isThere() ? problemWith(choice.address) : noDecoder);
    const playing = createPlaying({
      clock,
      retryTimes,
      isRepeated: () => choice.isRepeated,
      playing: (isPlaying) => object.patch({ outputs: { isPlaying: { value: isPlaying } } }),
      waiting: (isWaiting) => object.patch({ outputs: { isWaiting: { value: isWaiting } } }),
      finished: () => object.emit("finished"),
      problem: tell,
    });
    function play(): void {
      const problem = problemNow();
      if (problem !== undefined) {
        playing.stop();
        return tell(problem);
      }
      playing.play(sourceOf(choice));
    }
    const previews = new Set<OutgoingStream>();
    /** Plays it once for one browser, from its beginning, whatever the player does itself. The stream is closed when it is over. */
    function preview(stream: OutgoingStream): void {
      const problem = problemNow();
      // Whoever wants to listen is told why.
      if (problem !== undefined) throw new F1Error("failed", problem);
      const source = sourceOf(choice);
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
      if (playing.isOn && (before.file !== choice.file || before.address !== choice.address)) play();
    }
    const end = () => {
      playing.stop();
      for (const stream of [...previews]) stream.close();
      all.delete(end);
    };
    const object = f1.announce(id, {
      type: [audioPlayer],
      name,
      persist: true,
      outputs: { isPlaying: { value: false }, isWaiting: { value: false }, ...outputsOf(choice) },
      onInput: { file: (file) => change({ file }), address: (address) => change({ address }), isRepeated: (isRepeated) => change({ isRepeated }) },
      onStreamOutput: { audio: playing.connect, _preview: preview },
      onCall: {
        play,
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
    start(id, name, { file: String(outputs.file?.value ?? ""), address: String(outputs.address?.value ?? ""), isRepeated: outputs.isRepeated?.value === true });
  }
  return {
    make(given) {
      const name = nameFrom(given, "A player");
      const id = makeId("player", name);
      start(id, name, { file: "", address: "", isRepeated: false });
      return `${f1.name}/${id}`;
    },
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
