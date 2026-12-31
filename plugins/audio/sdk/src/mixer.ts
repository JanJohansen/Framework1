import type { IncomingStream } from "@f1/sdk";

/** The three priorities of what is played, from the lowest. Each is an input of `audio.browser@1` with the same name. */
export const priorities = ["audio", "announcement", "alarm"] as const;
export type Priority = (typeof priorities)[number];

/** Samples of 16 bits. With several channels, the samples of one moment are beside each other. */
export interface SampleFormat {
  readonly sampleRate: number;
  readonly channels: number;
}

/** Something that is being played on a speaker. */
export interface Track {
  /** Comes right after what came before. */
  add(data: Uint8Array): void;
  /** Nothing more comes. `heard` is called when all of it has been heard. */
  end(heard: () => void): void;
  /** Becomes silent at once. */
  stop(): void;
}

/** What the mixer plays on. In a browser it is made of `AudioContext`, and in a test it is made up. */
export interface Speaker {
  /** Whether anything can be heard now. A page is silent until its user has clicked or pressed a key. */
  canPlay(): boolean;
  begin(priority: Priority, format: SampleFormat): Track;
  /** From 0 to 1, for all that is played with the priority, also later. */
  setVolume(priority: Priority, volume: number): void;
}

/** A sound that is played, or waits for its turn. */
export interface Playing {
  /** Finished when all of it has been heard, or it was stopped. */
  readonly ended: Promise<void>;
  stop(): void;
}

/** In seconds. How much is kept of what waits for its turn. */
export const longestWaiting = 60;
/** The volume of `audio` while an announcement is played, until another one is set. */
export const usualLoweredVolume = 0.1;

/** What belongs together in a stream: from its first piece to the one with the mark *end*. */
interface Section {
  /** What it came with, since what comes later in the same stream never replaces it. */
  readonly source: object;
  readonly format: SampleFormat;
  /** Whether all of it is kept while it waits, however long it is. */
  readonly keepsAll: boolean;
  waiting: Uint8Array[];
  waitingBytes: number;
  /** Whether something has been left out, since it was too long. */
  isCut: boolean;
  hasEnded: boolean;
  isOver: boolean;
  track?: Track;
  readonly over: () => void;
}

/**
 * Decides what is heard in a browser. An announcement lowers the volume of `audio`, and an alarm mutes both. Announcements wait for each other, and so do alarms, while the latest
 * `audio` replaces the one before it. Get one with `createMixer`. The one of the page is behind `playLink` and `playSound`.
 */
export interface Mixer {
  /** Plays everything that comes in a stream which stays open, as that of a link does. Something is played from a first piece to the mark *end*. */
  playLink(stream: IncomingStream, priority: Priority): void;
  /** Plays one sound, which is the whole stream. All of it is kept while it waits. */
  playSound(stream: IncomingStream, priority: Priority, format: SampleFormat): Playing;
  /** The volume of `audio` while an announcement is played, from 0 to 1. It counts at once. */
  setLoweredVolume(volume: number): void;
  /** Whether something is played with the priority now. */
  isActive(priority: Priority): boolean;
  /** Called each time that `isActive` has changed. */
  onChange(listener: () => void): void;
}

export function createMixer(speaker: Speaker): Mixer {
  /** What is played with each priority, and what waits for it. */
  const queues: Record<Priority, Section[]> = { audio: [], announcement: [], alarm: [] };
  const volumes: Record<Priority, number> = { audio: 1, announcement: 1, alarm: 1 };
  let loweredVolume = usualLoweredVolume;
  const listeners: (() => void)[] = [];
  const isActive = (priority: Priority) => queues[priority].length > 0;

  function update() {
    const now: Record<Priority, number> = { audio: isActive("alarm") ? 0 : isActive("announcement") ? loweredVolume : 1, announcement: isActive("alarm") ? 0 : 1, alarm: 1 };
    for (const priority of priorities) if (volumes[priority] !== now[priority]) speaker.setVolume(priority, (volumes[priority] = now[priority]));
    for (const listener of listeners) listener();
  }

  /** Begins the first in the queue, if it has not begun. */
  function begin(priority: Priority) {
    const section = queues[priority][0];
    if (!section || section.track) return;
    const track = (section.track = speaker.begin(priority, section.format));
    // One that is too long to wait is heard as it is now, instead of a minute late for as long as it goes on.
    if (!section.isCut || section.hasEnded) for (const data of section.waiting) track.add(data);
    section.waiting = [];
    if (section.hasEnded) track.end(() => finish(priority, section));
  }

  /** Takes it out of the queue, whether it was heard or not. */
  function finish(priority: Priority, section: Section) {
    if (section.isOver) return;
    section.isOver = true;
    section.waiting = [];
    queues[priority] = queues[priority].filter((each) => each !== section);
    begin(priority);
    update();
    section.over();
  }

  function start(source: object, priority: Priority, format: SampleFormat, keepsAll: boolean, over: () => void = () => {}): Section {
    const section: Section = { source, format, keepsAll, waiting: [], waitingBytes: 0, isCut: false, hasEnded: false, isOver: false, over };
    const replaced = priority === "audio" ? queues.audio.filter((each) => each.source !== source) : [];
    queues[priority].push(section);
    for (const each of replaced) {
      each.track?.stop();
      finish(priority, each);
    }
    begin(priority);
    update();
    return section;
  }

  function add(section: Section, data: Uint8Array) {
    if (section.isOver) return;
    if (section.track) return section.track.add(data);
    section.waiting.push(data);
    section.waitingBytes += data.length;
    const most = longestWaiting * section.format.sampleRate * section.format.channels * 2;
    while (!section.keepsAll && section.waitingBytes > most) {
      section.isCut = true;
      section.waitingBytes -= section.waiting.shift()!.length;
    }
  }

  function end(priority: Priority, section: Section) {
    if (section.isOver || section.hasEnded) return;
    section.hasEnded = true;
    section.track?.end(() => finish(priority, section));
  }

  return {
    playLink(stream, priority) {
      const format = formatOf(stream);
      let section: Section | undefined;
      const endSection = () => {
        if (section) end(priority, section);
        section = undefined;
      };
      stream.onPiece(({ data, isEnd }) => {
        // What a silent page has missed is not to be heard later.
        if (data.length > 0 && speaker.canPlay()) add((section ??= start(stream, priority, format, false)), data);
        if (isEnd) endSection();
      });
      stream.onClosed(endSection);
    },
    playSound(stream, priority, format) {
      const { promise: ended, resolve } = Promise.withResolvers<void>();
      let section: Section | undefined;
      let isStopped = false;
      const finishSound = () => {
        if (section) end(priority, section);
        else resolve();
      };
      stream.onPiece(({ data, isEnd }) => {
        if (isStopped) return;
        if (data.length > 0 && speaker.canPlay()) add((section ??= start(stream, priority, format, true, resolve)), data);
        if (isEnd) finishSound();
      });
      stream.onClosed(finishSound);
      return {
        ended,
        stop() {
          if (isStopped) return;
          isStopped = true;
          stream.close();
          section?.track?.stop();
          if (section) finish(priority, section);
          resolve();
        },
      };
    },
    setLoweredVolume(volume) {
      loweredVolume = volume;
      update();
    },
    isActive,
    onChange: (listener) => void listeners.push(listener),
  };
}

/** What the format of a stream says. Without a number of channels, there is one. */
export function formatOf({ format }: Pick<IncomingStream, "format">): SampleFormat {
  const { sampleRate = 48000, channels = 1 } = format as { sampleRate?: number; channels?: number };
  return { sampleRate, channels };
}
