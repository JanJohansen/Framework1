import { F1Error, type Client, type IncomingStream, type OutgoingStream, type StreamFormat } from "@f1/sdk";

/** In milliseconds. How long it waits before it tries again with a browser that is connected, but whose stream failed. */
export const tryAgainAfter = 1500;

/** Somebody who is to hear what is passed on. */
export interface Target {
  /** The ID of an `audio.browser@1`. */
  readonly id: string;
  readonly name: string;
  readonly isOnline: boolean;
}

export interface PassingOptions {
  readonly f1: Client;
  /** Who hears it now. It is asked when something begins, and again after `update`. */
  targets(): readonly Target[];
  /** What is wrong with each target, by its ID. It has only those that something is wrong with. */
  problems(texts: ReadonlyMap<string, string>): void;
  /** Whether something is played now, and not only whether a link is open. */
  playing(isPlaying: boolean): void;
}

/**
 * Passes streams on to the same input of several browsers. An incoming stream is open for as long as its link is, so there is an outgoing one for each target only while something is played. Each target has
 * streams of its own, so one that fails does not disturb the others. Speaker groups and the reply of a router are made of it. Get one with `createPassing`.
 */
export interface Passing {
  /** `input` is that of the targets. */
  receive(stream: IncomingStream, input: string): void;
  /** The targets may be others now. One that is new hears the rest of what is played. */
  update(): void;
  stop(): void;
}

/** What is played now from one stream. */
interface Section {
  readonly input: string;
  readonly format: StreamFormat;
  readonly outgoing: Map<string, Outgoing>;
}
interface Outgoing {
  /** Missing until it is open. */
  stream?: OutgoingStream;
  /** What came before that. */
  waiting: Uint8Array[];
  isEnded: boolean;
}

export function createPassing({ f1, targets, problems, playing }: PassingOptions): Passing {
  const sections = new Set<Section>();
  const wrong = new Map<string, string>();
  const offline = "it is offline";
  const timers = new Set<ReturnType<typeof setTimeout>>();

  function tell(id: string, problem: string | undefined) {
    if (wrong.get(id) === problem) return;
    if (problem === undefined) wrong.delete(id);
    else wrong.set(id, problem);
    problems(wrong);
  }

  /** Opens a stream to a target, and gives it what has come meanwhile. */
  async function open(section: Section, { id, name }: Target) {
    const outgoing: Outgoing = { waiting: [], isEnded: false };
    section.outgoing.set(id, outgoing);
    const failed = (reason: string) => {
      if (section.outgoing.get(id) !== outgoing) return;
      section.outgoing.delete(id);
      tell(id, `${name}: ${reason}`);
      if (outgoing.isEnded) return;
      const timer = setTimeout(() => {
        timers.delete(timer);
        update();
      }, tryAgainAfter);
      timers.add(timer);
    };
    try {
      const stream = await f1.sendStream(`${id}:inputs.${section.input}`, [section.format]);
      if (section.outgoing.get(id) !== outgoing) return stream.close();
      outgoing.stream = stream;
      tell(id, undefined);
      stream.onClosed(() => failed("the connection to it has ended"));
      for (const data of outgoing.waiting) stream.send(data);
      outgoing.waiting = [];
      if (outgoing.isEnded) finish(section, id);
    } catch (error) {
      failed(error instanceof F1Error && error.code === "offline" ? offline : error instanceof Error ? error.message : String(error));
    }
  }

  /** Nothing more comes for this target. */
  function finish(section: Section, id: string) {
    const outgoing = section.outgoing.get(id);
    if (!outgoing) return;
    outgoing.isEnded = true;
    // It is still being opened, and is then given what waits.
    if (!outgoing.stream) return;
    section.outgoing.delete(id);
    outgoing.stream.send(new Uint8Array(), { isEnd: true });
    outgoing.stream.close();
  }

  function fill(section: Section) {
    const wanted = targets();
    for (const id of [...section.outgoing.keys()]) if (!wanted.some((target) => target.id === id)) finish(section, id);
    for (const target of wanted) {
      if (section.outgoing.has(target.id)) continue;
      if (target.isOnline) void open(section, target);
      else tell(target.id, `${target.name}: ${offline}`);
    }
  }

  function update() {
    for (const section of sections) fill(section);
    const now = targets();
    for (const id of [...wrong.keys()]) {
      const target = now.find((each) => each.id === id);
      // What failed while it was offline says nothing about it now.
      if (!target || (target.isOnline && wrong.get(id)!.endsWith(`: ${offline}`))) tell(id, undefined);
    }
  }

  return {
    receive(stream, input) {
      let section: Section | undefined;
      function end() {
        if (!section) return;
        for (const id of [...section.outgoing.keys()]) finish(section, id);
        sections.delete(section);
        section = undefined;
        if (sections.size === 0) playing(false);
      }
      stream.onPiece(({ data, isEnd }) => {
        if (data.length > 0) {
          if (!section) {
            section = { input, format: stream.format, outgoing: new Map() };
            sections.add(section);
            if (sections.size === 1) playing(true);
            fill(section);
          }
          for (const outgoing of section.outgoing.values()) {
            if (outgoing.stream) outgoing.stream.send(data);
            else outgoing.waiting.push(data);
          }
        }
        if (isEnd) end();
      });
      stream.onClosed(end);
    },
    update,
    stop() {
      for (const timer of timers) clearTimeout(timer);
      for (const section of sections) for (const id of [...section.outgoing.keys()]) finish(section, id);
      sections.clear();
    },
  };
}
