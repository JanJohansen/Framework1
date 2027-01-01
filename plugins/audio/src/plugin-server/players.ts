import { F1Error, nameFrom, type Client, type LiveObject, type OutgoingStream } from "@f1/sdk";
import { audioPlayer, isUrl, largestFile, portsWithFolder } from "../types/index.ts";
import { checkedAddress, findAddress } from "./addresses.ts";
import { noDecoder, type Decoder } from "./decoder.ts";
import type { Files } from "./files.ts";
import type { MakeId } from "./ids.ts";
import { createPlayOrder } from "./play-order.ts";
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
  /** Such as `music/Jazz/`. All files when it is empty. */
  readonly folder: string;
  /** When it is empty, the folder is played from its beginning. */
  readonly source: string;
  readonly isRepeated: boolean;
  readonly isShuffled: boolean;
  readonly hasAutoplay: boolean;
}
const nothingChosen: Choice = { folder: "", source: "", isRepeated: false, isShuffled: false, hasAutoplay: false };
const outputsOf = ({ folder, source, isRepeated, isShuffled, hasAutoplay }: Choice) => ({ folder: { value: folder }, source: { value: source }, isRepeated: { value: isRepeated }, isShuffled: { value: isShuffled }, hasAutoplay: { value: hasAutoplay } });
const noFiles = () => new F1Error("not-found", "There are no audio files in the folder");
/** A folder is written with a slash at its end, so that `music/Jazz` does not begin the name of `music/Jazz and blues`. */
const folderFrom = (text: string) => (text.trim() === "" || text.trim().endsWith("/") ? text.trim() : `${text.trim()}/`);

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
    const order = createPlayOrder();
    /** What is played now, or was played last, which the next one follows. */
    let played = "";
    /** Counts what the user has asked for, so that an older answer about the files does not count any more. */
    let asked = 0;
    let stops = 0;
    /** One step after the other, so that two quick ones go two files on. */
    let steps: Promise<unknown> = Promise.resolve();
    const tellPlayed = (source: string) => object.patch({ outputs: { playedSource: { value: source } } });
    const tell = (text: string | undefined): void => object.patch({ outputs: { error: { value: text === undefined ? [] : [text] } } });
    /** Why it cannot be played now. Neither reason is different in a moment, so there is no use in trying again. */
    const problemNow = (source: string) => (!isUrl(source) ? undefined : decoder.isThere() ? problemWith(source) : noDecoder);
    const playing = createPlaying({
      clock,
      retryTimes,
      isRepeated: () => choice.isRepeated,
      canWait: () => choice.isRepeated || choice.hasAutoplay,
      async following() {
        if (!choice.hasAutoplay) return undefined;
        const before = asked;
        const next = order.next(await files.inFolder(choice.folder), played, choice.isShuffled);
        if (before !== asked || !next || (next.isNewRound && !choice.isRepeated)) return undefined;
        tellPlayed((played = next.source));
        return sourceOf(played);
      },
      ended: () => tellPlayed(""),
      playing: (isPlaying) => object.patch({ outputs: { isPlaying: { value: isPlaying } } }),
      waiting: (isWaiting) => object.patch({ outputs: { isWaiting: { value: isWaiting } } }),
      finished: () => object.emit("finished"),
      problem: tell,
    });
    function play(source: string): void {
      asked++;
      const problem = problemNow(source);
      if (problem !== undefined) {
        playing.stop();
        return tell(problem);
      }
      playing.play(sourceOf(source));
      tellPlayed((played = source));
    }
    /** As when somebody chooses it, so that a new round of the shuffle begins. */
    function playChosen(source: string): void {
      order.restart();
      play(source);
    }
    /** Plays the source, or the folder when none is chosen. */
    async function playAll(): Promise<void> {
      if (choice.source !== "" || choice.folder === "") return playChosen(choice.source);
      const mine = ++asked;
      const found = order.first(await files.inFolder(choice.folder), choice.isShuffled);
      if (mine !== asked) return;
      if (found === undefined) throw noFiles();
      play(found);
    }
    function step(direction: "next" | "previous"): Promise<void> {
      const stopsBefore = stops;
      const done = steps.then(async () => {
        const inFolder = await files.inFolder(choice.folder);
        // Somebody has stopped it meanwhile. Other steps do not count, since they are waited for.
        if (stops !== stopsBefore) return;
        const found = direction === "next" ? order.next(inFolder, played || choice.source, choice.isShuffled)?.source : order.previous(inFolder, played || choice.source, choice.isShuffled);
        if (found === undefined) throw noFiles();
        play(found);
      });
      steps = done.catch(() => {});
      return done;
    }
    const previews = new Set<OutgoingStream>();
    /** Plays it once for one browser, from its beginning, whatever the player does itself. The stream is closed when it is over. */
    function preview(stream: OutgoingStream): void {
      const { source: chosen, folder } = choice;
      const problem = problemNow(chosen);
      // Whoever wants to listen is told why.
      if (problem !== undefined) throw new F1Error("failed", problem);
      const source: PlayedSource =
        chosen !== "" || folder === ""
          ? sourceOf(chosen)
          : {
              canComeBack: false,
              async open(signal) {
                const [found] = await files.inFolder(folder);
                if (found === undefined) throw noFiles();
                return sourceOf(found).open(signal);
              },
            };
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
      // What is played goes on until something else is chosen.
      const isOutside = changes.folder !== undefined && !isUrl(choice.source) && !choice.source.startsWith(choice.folder);
      if (isOutside) choice = { ...choice, source: "" };
      object.patch({ outputs: outputsOf(choice), ...(before.folder !== choice.folder && { definition: portsWithFolder(choice.folder) }) });
      // As when somebody chooses another station.
      if (playing.isOn && changes.source && changes.source !== played) playChosen(changes.source);
    }
    const replace = (before: string, now: string) => {
      if (played === before) {
        played = now;
        if (playing.isOn) tellPlayed(now);
      }
      if (choice.source !== before) return;
      // The content is the same, so what is played goes on.
      choice = { ...choice, source: now };
      object.patch({ outputs: outputsOf(choice) });
    };
    replacing.add(replace);
    function stop() {
      asked++;
      stops++;
      playing.stop();
    }
    const end = () => {
      stops++;
      replacing.delete(replace);
      playing.stop();
      for (const stream of [...previews]) stream.close();
      all.delete(end);
    };
    const object = f1.announce(id, {
      type: [audioPlayer],
      name,
      persist: true,
      definition: portsWithFolder(choice.folder),
      outputs: { isPlaying: { value: false }, isWaiting: { value: false }, playedSource: { value: "" }, ...outputsOf(choice) },
      onInput: {
        folder: (folder) => change({ folder: folderFrom(folder) }),
        source: (source) => change({ source: String(source).trim() }),
        isRepeated: (isRepeated) => change({ isRepeated }),
        isShuffled: (isShuffled) => change({ isShuffled }),
        hasAutoplay: (hasAutoplay) => change({ hasAutoplay }),
      },
      onStreamOutput: { audio: playing.connect, _preview: preview },
      onCall: {
        play: playAll,
        next: () => step("next"),
        previous: () => step("previous"),
        playSource: ({ source }) => playChosen(source.trim()),
        stop,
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
    const isOn = (output: string) => outputs[output]?.value === true;
    start(id, name, { folder: String(outputs.folder?.value ?? ""), source: savedSource(outputs), isRepeated: isOn("isRepeated"), isShuffled: isOn("isShuffled"), hasAutoplay: isOn("hasAutoplay") });
  }
  return {
    make(given) {
      const name = nameFrom(given, "A player");
      const id = makeId("player", name);
      start(id, name, nothingChosen);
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
