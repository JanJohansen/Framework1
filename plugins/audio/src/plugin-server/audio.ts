import { pluginConfiguration, type Client, type LiveObject } from "@f1/sdk";
import { allBrowsersId, audioManager, audioPlayer, audioSettings, globalPushToTalk, managerId, settingsId, speakerGroup } from "../types/index.ts";
import { followBrowsers } from "./browsers.ts";
import type { Decoder } from "./decoder.ts";
import { startFiles } from "./files.ts";
import { listFolders } from "./folders.ts";
import { createIds, savedObjects } from "./ids.ts";
import { oldFileType, removeOldFiles, sourceFromSaved } from "./migration.ts";
import { startPlayers } from "./players.ts";
import type { Clock } from "./playing.ts";
import { startRouters } from "./routers.ts";
import { startSpeakerGroups } from "./speaker-groups.ts";

export interface AudioOptions {
  readonly f1: Client;
  /** The folder for the files of the plugin. */
  readonly folder: string;
  readonly decoder: Decoder;
  readonly clock: Clock;
  /** In milliseconds. How long a player waits before each new attempt after an interruption. */
  readonly retryTimes: readonly number[];
}

/** The plugin while it runs. `startAudio` starts it. */
export interface Audio {
  stop(): void;
}

/** Announces the saved objects again, and `audio/manager`, which makes new ones. */
export async function startAudio({ f1, folder, decoder, clock, retryTimes }: AudioOptions): Promise<Audio> {
  const [browsers, ...saved] = await Promise.all([followBrowsers(f1), ...[speakerGroup.name, globalPushToTalk.name, audioPlayer.name, oldFileType].map((name) => savedObjects(f1, name))] as const);
  const [savedGroups, savedRouters, savedPlayers, oldFiles] = saved as [Saved, Saved, Saved, Saved];
  const makeId = createIds([allBrowsersId, ...saved.flatMap((objects) => [...objects.keys()])]);
  // Until 2027-01-01, the volume was in the settings.
  const oldSettings = (await f1.get(settingsId).catch(() => undefined)) as LiveObject | undefined;
  const groups = startSpeakerGroups(f1, browsers, makeId, savedGroups, oldSettings?.config?.announcementVolume);
  const routers = startRouters(f1, browsers, makeId, savedRouters);
  const files = await startFiles(folder, decoder, () => manager.patch({ outputs: soundsNow() }));
  const soundsNow = () => ({ _sounds: { value: [...files.sounds()] } });
  const players = startPlayers({ f1, files, decoder, clock, retryTimes, makeId, saved: savedPlayers, savedSource: (outputs) => sourceFromSaved(outputs, f1.name, oldFiles) });
  removeOldFiles(f1, oldFiles);

  const manager = f1.announce(managerId.slice(managerId.indexOf("/") + 1), {
    type: [audioManager],
    name: "Audio",
    outputs: { hasDecoder: { value: decoder.isThere() }, ...soundsNow(), _musicFolder: { value: "" } },
    onStreamInput: { upload: files.receive },
    onCall: {
      makeSpeakerGroup: ({ name, members = [] }) => groups.make(name, members),
      makeGlobalPushToTalk: ({ name }) => routers.make(name),
      makePlayer: ({ name }) => players.make(name),
      upload: ({ fileName, bytes }) => files.upload(fileName, bytes),
      saveFile: ({ upload }) => files.save(upload),
      async renameFile({ source, name }) {
        const now = await files.rename(source, name);
        players.replaceSource(source, now);
        return now;
      },
      removeFile: ({ source }) => files.remove(source),
      listMusic: () => files.music(),
      listFolders: async ({ folder }) => {
        const { folders, ...others } = await listFolders(folder);
        return { ...others, folders: [...folders] };
      },
    },
  });
  f1.announce(settingsId.slice(settingsId.indexOf("/") + 1), {
    type: [audioSettings, pluginConfiguration],
    name: "Audio",
    async onConfig({ musicFolder = "" }) {
      let used = "";
      try {
        used = await files.useMusicFolder(musicFolder);
      } finally {
        manager.patch({ outputs: { _musicFolder: { value: used } } });
      }
    },
  });
  return {
    stop() {
      players.stop();
      groups.stop();
      routers.stop();
    },
  };
}

type Saved = Awaited<ReturnType<typeof savedObjects>>;
