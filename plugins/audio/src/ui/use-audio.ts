import { computed } from "vue";
import type { LiveObject, Subscription, TypeReference } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { audioBrowser, audioManager, audioPlayer, globalPushToTalk, managerId, speakerGroup } from "../types/index.ts";

/** In bytes. A file is sent in pieces, so that no message is too large. */
const pieceSize = 96_000;

export interface Named {
  readonly id: string;
  readonly name: string;
}
interface Shown extends Named {
  readonly problems: readonly string[];
}
export interface ShownGroup extends Shown {
  readonly isPlaying: boolean;
  /** Whether it is the one with all browsers, which nobody changes. */
  readonly hasAll: boolean;
  /** In percent. Only the one with all browsers has it. */
  readonly announcementVolume?: number;
  readonly members: readonly Named[];
}
export interface ShownRouter extends Shown {
  readonly isActive: boolean;
  readonly isReplying: boolean;
  /** The ID of the browser that talks, or that talked last. */
  readonly device: string;
}
export interface ShownPlayer extends Shown {
  readonly isPlaying: boolean;
  /** Whether it begins when it is linked to something that plays it. */
  readonly isWaiting: boolean;
  readonly folder: string;
  readonly source: string;
  /** What is played now. Empty when nothing is. */
  readonly playedSource: string;
  readonly isRepeated: boolean;
  readonly isShuffled: boolean;
  readonly hasAutoplay: boolean;
}
export interface ShownFile {
  /** What a player plays it with. */
  readonly source: string;
  readonly name: string;
  readonly format: string;
  readonly bytes: number;
  /** `null` until it is known. */
  readonly seconds: number | null;
}

/** A name that is not used, which can be changed afterwards. */
export function freeName(name: string, others: readonly Named[]): string {
  let number = 1;
  while (others.some((other) => other.name === (number === 1 ? name : `${name} ${number}`))) number++;
  return number === 1 ? name : `${name} ${number}`;
}
export const problemOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** What the plugin server has, and what the page asks it for. It is subscribed to while the component is there. Call it in `setup`. */
export function useAudio() {
  const f1 = useF1();
  const listed = (type: TypeReference, ...outputs: string[]) => {
    const found = f1.subscribe({ type }, [...outputs, "error"].map((output) => `outputs.${output}`)) as unknown as Subscription<Record<string, LiveObject> | undefined>;
    return {
      ready: found.ready,
      objects: computed(() =>
        Object.entries(found.data ?? {})
          .map(([id, { name, outputs: values }]) => ({ id, name: name ?? id, problems: (values?.error?.value ?? []) as string[], value: (output: string) => values?.[output]?.value as any }))
          .sort((first, second) => first.name.localeCompare(second.name)),
      ),
    };
  };
  const browsers = listed(audioBrowser);
  const groups = listed(speakerGroup, "isPlaying", "_hasAll", "_members", "announcementVolume");
  const routers = listed(globalPushToTalk, "isActive", "isReplying", "device");
  const players = listed(audioPlayer, "isPlaying", "isWaiting", "folder", "source", "playedSource", "isRepeated", "isShuffled", "hasAutoplay");
  const manager = listed(audioManager, "hasDecoder", "_sounds");
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  const ask = (call: string, given: Record<string, unknown>) => f1.call(`${managerId}:calls.${call}`, given) as Promise<string>;

  return {
    /** When all that there was from the start has come. */
    ready: Promise.all([browsers, groups, routers, players, manager].map(({ ready }) => ready)),
    /** F1 decides, but what it would refuse is not offered. */
    canChange: computed(() => me.data?.outputs?.administrator?.value === true && f1.connection === "connected"),
    hasDecoder: computed(() => manager.objects.value[0]?.value("hasDecoder") !== false),
    /** Those that are connected. */
    browsers: computed<Named[]>(() => browsers.objects.value.map(({ id, name }) => ({ id, name }))),
    groups: computed<ShownGroup[]>(() =>
      groups.objects.value
        .map(({ id, name, problems, value }) => ({ id, name, problems, isPlaying: value("isPlaying") === true, hasAll: value("_hasAll") === true, members: value("_members") ?? [], announcementVolume: value("announcementVolume") }))
        .sort((first, second) => Number(second.hasAll) - Number(first.hasAll)),
    ),
    routers: computed<ShownRouter[]>(() => routers.objects.value.map(({ id, name, problems, value }) => ({ id, name, problems, isActive: value("isActive") === true, isReplying: value("isReplying") === true, device: value("device") ?? "" }))),
    players: computed<ShownPlayer[]>(() => players.objects.value.map(({ id, name, problems, value }) => ({ id, name, problems, isPlaying: value("isPlaying") === true, isWaiting: value("isWaiting") === true, folder: value("folder") ?? "", source: value("source") ?? "", playedSource: value("playedSource") ?? "", isRepeated: value("isRepeated") === true, isShuffled: value("isShuffled") === true, hasAutoplay: value("hasAutoplay") === true }))),
    files: computed<ShownFile[]>(() => manager.objects.value[0]?.value("_sounds") ?? []),
    /** Each returns the ID of the new object. */
    makeSpeakerGroup: (name: string, members: readonly string[] = []) => ask("makeSpeakerGroup", { name, members }),
    makeGlobalPushToTalk: (name: string) => ask("makeGlobalPushToTalk", { name }),
    makePlayer: (name: string) => ask("makePlayer", { name }),
    renameFile: (source: string, name: string) => ask("renameFile", { source, name }),
    removeFile: (source: string) => ask("removeFile", { source }),
    /** Finished when the file can be played. `sent` is called when all of it is on its way. */
    async upload(file: File, sent: () => void): Promise<string> {
      const upload = await ask("upload", { fileName: file.name, bytes: file.size });
      const stream = await f1.sendStream(`${managerId}:inputs.upload`, [{ upload, complete: true }]);
      const data = new Uint8Array(await file.arrayBuffer());
      for (let place = 0; place < data.length; place += pieceSize) stream.send(data.subarray(place, place + pieceSize));
      stream.send(new Uint8Array(), { isEnd: true });
      sent();
      return ask("saveFile", { upload });
    },
    set: (id: string, input: string, value: unknown) => f1.patch(id, { inputs: { [input]: { value } } }),
    call: (id: string, call: string, given?: Record<string, unknown>) => f1.call(`${id}:calls.${call}`, given),
  };
}
export type AudioOnPage = ReturnType<typeof useAudio>;
