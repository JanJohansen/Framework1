/** The types of the objects of the plugin. A page announces its browser, the plugin server announces the others, and the UI reads them. */
import { defineType, defineValueType } from "@f1/sdk";

/** What a browser records, and what a player gives. The sample rate is that which most devices use themselves. */
export const recordedFormat = { audio: "pcm-s16", sampleRate: 48000, channels: 1 } as const;
export const playedFormat = { audio: "pcm-s16", sampleRate: 48000, channels: 2 } as const;

/** Any sample rate, with one channel or several. */
const anyAudio = { type: "audio@1", formats: [{ audio: "pcm-s16" }] } as const;
const recorded = { type: "audio@1", formats: [recordedFormat] } as const;
const played = { type: "audio@1", formats: [playedFormat] } as const;
const text = "string@1";
const nameArgument = { valueType: { type: "string@1", maxLength: 80 }, name: "Name" } as const;
const ids = { type: "list@1", items: "string@1" } as const;

/** The inputs of everything that plays, one for each priority. */
const speakerInputs = {
  audio: { portType: "stream", valueType: anyAudio, severalSenders: true, name: "Audio", description: "Such as music. The latest replaces the one before it" },
  announcement: { portType: "stream", valueType: anyAudio, severalSenders: true, name: "Announcement", description: "Lowers the volume of audio. Several wait for each other" },
  alarm: { portType: "stream", valueType: anyAudio, severalSenders: true, name: "Alarm", description: "Mutes audio and announcements. Several wait for each other" },
} as const;

export const audioBrowser = defineType({
  name: "audio.browser@1",
  names: { one: "Browser with audio", several: "Browsers with audio" },
  description: "The microphone and the speaker of a browser. It records only while a button is held",
  inputs: speakerInputs,
  outputs: {
    microphone: { portType: "stream", valueType: recorded, name: "Microphone", description: "What is said while the button is held" },
    isTalking: { portType: "state", valueType: "boolean@1", name: "Talking", description: "Whether the button is held" },
    _routedMicrophone: { portType: "stream", valueType: "audio@1", name: "Routed microphone", description: "What is said to a global push to talk, and to nobody else. The format has its ID" },
  },
});

export const speakerGroup = defineType({
  name: "audio.speaker-group@1",
  names: { one: "Speaker group", several: "Speaker groups" },
  description: "Plays the same in several browsers. Each input is passed on to the same input of the members",
  inputs: speakerInputs,
  outputs: {
    isPlaying: { portType: "state", valueType: "boolean@1", name: "Playing", description: "Whether something is played right now" },
    _members: { portType: "state", valueType: { type: "list@1", items: { type: "record@1", fields: { id: text, name: text } } }, name: "Members", description: "The browsers that it plays in, with the names that they had last" },
    _hasAll: { portType: "state", valueType: "boolean@1", name: "All browsers", description: "Whether every connected browser is a member" },
  },
  calls: {
    change: { name: "Change", description: "Gives it another name or other members", arguments: { name: { ...nameArgument, optional: true }, members: { valueType: ids, optional: true, description: "The IDs of browsers with audio" } }, forAdministrators: true },
    remove: { name: "Remove", forAdministrators: true },
  },
});

export const globalPushToTalk = defineType({
  name: "audio.global-push-to-talk@1",
  names: { one: "Global push to talk", several: "Global push to talk" },
  description: "The microphone of whichever browser holds its button. The reply is played in the same browser",
  inputs: { reply: { portType: "stream", valueType: anyAudio, name: "Reply", description: "Played as an announcement in the browser that talked last" } },
  outputs: {
    microphone: { portType: "stream", valueType: recorded, name: "Microphone", description: "What is said in the browser that is talking" },
    isActive: { portType: "state", valueType: "boolean@1", name: "Active", description: "Whether somebody is talking" },
    device: { portType: "state", valueType: text, name: "Device", description: "The ID of the browser that talks, or that talked last" },
    isReplying: { portType: "state", valueType: "boolean@1", name: "Replying", description: "Whether a reply is played" },
  },
  calls: {
    start: { name: "Start", description: "Begins to take what is said in a browser. Only that browser can ask for it", arguments: { device: { valueType: text, name: "Device", description: "The ID of the browser with audio" } } },
    stop: { name: "Stop", description: "Ends it, for the browser that talks" },
    rename: { name: "Rename", arguments: { name: nameArgument }, forAdministrators: true },
    remove: { name: "Remove", forAdministrators: true },
  },
});

/**
 * What is played: a file, as `sounds/Doorbell.wav` or `music/Jazz/Evening.flac`, or a URL. The page shows it as a list of files or a field for the URL. It is a text, so that a flow can link
 * one to it.
 */
export const audioSource = defineValueType({ name: "audio.source@1", valueType: "string@1", description: "What a player plays: a file, such as sounds/Doorbell.wav or music/Jazz/Evening.flac, or a URL" });
/** What a source begins with, for the files that are uploaded, and for those in the folder that an administrator has chosen. Everything else is a URL. */
export const soundsStart = "sounds/";
export const musicStart = "music/";
export const isUrl = (source: string): boolean => source !== "" && !source.startsWith(soundsStart) && !source.startsWith(musicStart);

export const sourceFolder = defineValueType({ name: "audio.source-folder@1", valueType: "string@1", description: "A folder that a player plays from, with its subfolders: sounds/, music/ or one in it, such as music/Jazz/. Empty for all files" });

const source = { portType: "state", valueType: audioSource, name: "Source", description: "The audio file that is played, which is one of those in the folder, or the URL of a radio station or a file. When it is empty, the folder is played from its first file, or from a random one with Shuffle" } as const;
const whatPlays = {
  folder: { portType: "state", valueType: sourceFolder, name: "Folder", description: "The folder that the source is chosen from, and that Next, Previous and Autoplay play. Empty for all files" },
  isRepeated: { portType: "state", valueType: "boolean@1", name: "Repeat", description: "Whether it begins again when it has ended, until it is stopped. With Autoplay, the whole folder is repeated" },
  isShuffled: { portType: "state", valueType: "boolean@1", name: "Shuffle", description: "Whether the files of the folder are played in random order. Each is played once before any is played again" },
  hasAutoplay: { portType: "state", valueType: "boolean@1", name: "Autoplay", description: "Whether it goes on with the next file of the folder when one has ended" },
} as const;
/** What a player says about its own source: it is one of the files in the folder, and the control lists only those. The type cannot describe `source` too, since F1 refuses a port with two value types. */
export const portsWithFolder = (folder: string) => {
  const inFolder = { ...source, valueType: { type: audioSource.name, folder } } as const;
  return { inputs: { source: inFolder }, outputs: { source: inFolder } } as const;
};

export const audioPlayer = defineType({
  name: "audio.player@1",
  names: { one: "Player", several: "Players" },
  description: "Plays audio files from a folder, or an internet radio station. Link its audio to a browser or a speaker group",
  inputs: whatPlays,
  outputs: {
    audio: { portType: "stream", valueType: played, name: "Audio", description: "What is played. Link it to a browser or a speaker group" },
    isPlaying: { portType: "state", valueType: "boolean@1", name: "Playing", description: "Whether it is playing" },
    isWaiting: { portType: "state", valueType: "boolean@1", name: "Waiting", description: "Whether it has been started, and begins when its audio is linked to something that plays it" },
    _preview: { portType: "stream", valueType: played, name: "Preview", description: "The same, played once from its beginning for the browser that listens to it, and for nobody else" },
    playedSource: { portType: "state", valueType: audioSource, name: "Played source", description: "The file or the URL that is played now. Empty when nothing is" },
    finished: { portType: "event", name: "Finished", description: "It has been played to its end, and with Autoplay the whole folder has" },
    ...whatPlays,
  },
  calls: {
    play: { name: "Play", description: "Plays its source from the beginning, or its folder when no source is chosen" },
    next: { name: "Next", description: "Plays the next file of the folder, and the first one after the last" },
    previous: { name: "Previous", description: "Plays the previous file of the folder" },
    playSource: { name: "Play source", description: "Plays another source once, so that one player can have several sounds. Link a text to it, such as from the block Set value", arguments: { source: { valueType: audioSource, description: "Such as sounds/Doorbell.wav, or a URL" } } },
    stop: { name: "Stop", description: "Stops it" },
    rename: { name: "Rename", arguments: { name: nameArgument }, forAdministrators: true },
    remove: { name: "Remove", forAdministrators: true },
  },
});

/** A file in Sounds, for the page Audio. */
const sound = { type: "record@1", fields: { source: text, name: text, format: text, bytes: "number@1", /** `null` until it is known. */ seconds: "json@1" } } as const;
const volume = { portType: "state", valueType: { type: "number@1", min: 0, max: 100, unit: "%" }, name: "Volume during announcements", description: "The volume of what is played on Audio, such as music, while an announcement is played. It counts in every browser" } as const;
/** Only the group with all browsers has it, since a browser can be in several groups, and the browser is what mixes. */
export const announcementVolumePorts = { inputs: { announcementVolume: volume }, outputs: { announcementVolume: volume } } as const;

/** In percent. The volume of `audio` during announcements, until another one is set. */
export const usualAnnouncementVolume = 10;
/** Set with a folder picker, which asks the computer that F1 runs on. */
export const serverFolder = defineValueType({ name: "audio.server-folder@1", valueType: "string@1", description: "The whole path of a folder on the computer that F1 runs on, such as D:\\Music or /music" });
export const audioSettings = defineType({
  name: "audio.settings@1",
  isSystem: true,
  description: "Where the music is that players can play",
  config: {
    musicFolder: { valueType: serverFolder, name: "Music folder", description: "A folder on the computer that F1 runs on. Players can play everything in it. F1 only reads it, and it is not in the backups" },
  },
});
export const settingsId = "audio/settings";

/** `parent` is `null` at the top. */
const listedFolder = { type: "record@1", fields: { path: text, parent: "json@1", audioFiles: "number@1", folders: { type: "list@1", items: { type: "record@1", fields: { name: text, path: text } } } } } as const;

/** What the page asks for, which belongs to no single object. */
export const audioManager = defineType({
  name: "audio.manager@1",
  isSystem: true,
  description: "Makes speaker groups, players and the rest, for the page Audio and the flow editor",
  inputs: { upload: { portType: "stream", valueType: "bytes@1", severalSenders: true, name: "Upload", description: "The content of an audio file. The format has the ID that `upload` gave" } },
  outputs: { hasDecoder: { portType: "state", valueType: "boolean@1", name: "Has ffmpeg", description: "Whether there is a decoder for other files than WAV, and for internet radio" },
    _sounds: { portType: "state", valueType: { type: "list@1", items: sound }, name: "Sounds", description: "The files that have been uploaded" },
    _musicFolder: { portType: "state", valueType: text, name: "Music folder", description: "The music folder that is used now, so that pages read the list again when it is another" },
  },
  calls: {
    makeSpeakerGroup: { name: "Create a speaker group", arguments: { name: nameArgument, members: { valueType: ids, optional: true } }, result: text, forAdministrators: true },
    makeGlobalPushToTalk: { name: "Create a global push to talk", arguments: { name: nameArgument }, result: text, forAdministrators: true },
    makePlayer: { name: "Create a player", arguments: { name: nameArgument }, result: text, forAdministrators: true },
    upload: { name: "Upload", description: "Gives the ID for a file that is to be sent", arguments: { fileName: { valueType: text }, bytes: { valueType: "number@1" } }, result: text, forAdministrators: true },
    saveFile: { name: "Save a file", description: "Waits for the file that is sent with the ID, and saves it. Gives its source", arguments: { upload: { valueType: text } }, result: text, forAdministrators: true },
    renameFile: { name: "Rename a file", description: "Also in the players that have it. Gives its new source", arguments: { source: { valueType: text }, name: nameArgument }, result: text, forAdministrators: true },
    removeFile: { name: "Remove a file", arguments: { source: { valueType: text } }, forAdministrators: true },
    listMusic: { name: "List the music", description: "The sources in the music folder", result: ids },
    listFolders: { name: "List folders", description: "The folders in a folder of the computer that F1 runs on, for the folder picker. An empty path is the top", arguments: { folder: { valueType: text } }, result: listedFolder, forAdministrators: true },
  },
});

/** The ID of the group with all browsers, which the plugin makes itself. */
export const allBrowsersId = "all-browsers";
export const managerId = "audio/manager";
/** In bytes. Audio files are in every backup, so a long recording does not belong here. */
export const largestFile = 50 * 1024 * 1024;
