import { F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { allBrowsersId, announcementVolumePorts, speakerGroup, usualAnnouncementVolume } from "../types/index.ts";
import type { Browsers } from "./browsers.ts";
import type { MakeId } from "./ids.ts";
import { createPassing, type Target } from "./passing.ts";

interface Member {
  readonly id: string;
  /** What it was called last. F1 forgets a browser some minutes after it has gone, and the group does not. */
  readonly name: string;
}

/** The speaker groups: the one with all browsers, which is always there, and those that users have made. Get them from `startSpeakerGroups`. */
export interface SpeakerGroups {
  /** Returns the ID of the new group. */
  make(name: string, members: readonly string[]): string;
  stop(): void;
}

/** `oldVolume` is the volume during announcements that was set before it was a port. */
export function startSpeakerGroups(f1: Client, browsers: Browsers, makeId: MakeId, saved: ReadonlyMap<string, LiveObject>, oldVolume?: unknown): SpeakerGroups {
  const endings = new Set<() => void>();

  /** As it was set the last time. */
  function firstVolume(): number {
    const value = saved.get(allBrowsersId)?.outputs.announcementVolume?.value ?? oldVolume;
    return typeof value === "number" ? value : usualAnnouncementVolume;
  }

  /** Without `first`, its members are all browsers that are connected. */
  function start(id: string, name: string, first?: readonly Member[]) {
    let members = first;
    const targets = (): readonly Target[] => members?.map((member) => browsers.find(member.id, member.name)) ?? browsers.connected();
    const shown = () => targets().map((target) => ({ id: target.id, name: target.name }));
    const passing = createPassing({
      f1,
      targets,
      playing: (isPlaying) => object.patch({ outputs: { isPlaying: { value: isPlaying } } }),
      problems: (texts) => object.patch({ outputs: { error: { value: [...texts.values()] } } }),
    });
    // Only the group with all browsers has the volume, which the browsers read themselves, since they mix.
    const volume = first === undefined ? firstVolume() : undefined;
    const object = f1.announce(id, {
      type: [speakerGroup],
      ...(volume !== undefined && { definition: announcementVolumePorts, onInput: { announcementVolume: (value: number): void => object.patch({ outputs: { announcementVolume: { value } } } as never) } }),
      name,
      persist: true,
      outputs: { isPlaying: { value: false }, _hasAll: { value: first === undefined }, _members: { value: shown() }, ...(volume !== undefined && { announcementVolume: { value: volume } }) },
      onStreamInput: { audio: (stream) => passing.receive(stream, "audio"), announcement: (stream) => passing.receive(stream, "announcement"), alarm: (stream) => passing.receive(stream, "alarm") },
      // The one with all browsers is always there, and nobody decides who is in it.
      onCall: first && {
        change({ name: given, members: wanted }) {
          // Both are checked before anything is changed.
          const now = given === undefined ? undefined : nameFrom(given, "A speaker group");
          if (wanted) members = membersFrom(wanted, members!);
          object.patch({ ...(now !== undefined && { name: now }), outputs: { _members: { value: shown() } } });
          passing.update();
        },
        remove() {
          end();
          makeId.free(id);
          object.remove();
        },
      },
    });
    let latest = JSON.stringify(shown());
    function update() {
      if (isOver) return;
      const now = shown();
      if (members) members = now;
      if (JSON.stringify(now) !== latest) object.patch({ outputs: { _members: { value: now } } });
      latest = JSON.stringify(now);
      passing.update();
    }
    let isOver = false;
    function end() {
      isOver = true;
      passing.stop();
      endings.delete(end);
    }
    endings.add(end);
    browsers.onChange(update);
  }

  /** Only browsers with audio can be members, so that a group is never in itself. One that is offline can stay. */
  function membersFrom(ids: readonly string[], before: readonly Member[]): Member[] {
    return [...new Set(ids)].map((id) => {
      const known = before.find((member) => member.id === id);
      const { name, isOnline } = browsers.find(id, known?.name ?? id);
      if (!known && !isOnline) throw new F1Error("not-found", `There is no browser "${id}" that is connected and plays audio`);
      return { id, name };
    });
  }

  start(allBrowsersId, "All browsers");
  for (const [id, object] of saved) if (id !== allBrowsersId) start(id, object.name ?? id, (object.outputs._members?.value as Member[] | undefined) ?? []);

  return {
    make(given, ids) {
      const name = nameFrom(given, "A speaker group");
      const members = membersFrom(ids, []);
      const id = makeId("speaker-group", name);
      start(id, name, members);
      return `${f1.name}/${id}`;
    },
    stop: () => [...endings].forEach((end) => end()),
  };
}
