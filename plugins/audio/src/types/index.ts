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

/** The ID of an audio file. The page shows it as a list with the names. It is a text, so that a flow can link one to it. */
export const audioFileId = defineValueType({ name: "audio.file-id@1", valueType: "string@1" });

const whatPlays = {
  file: { portType: "state", valueType: audioFileId, name: "File", description: "The audio file that is played, which is uploaded on the page Audio" },
  address: { portType: "state", valueType: text, name: "Address", description: "The URL of a radio station or a file, which is played instead of the file" },
  isRepeated: { portType: "state", valueType: "boolean@1", name: "Repeat", description: "Whether it begins again when it has ended, until it is stopped" },
} as const;

export const audioPlayer = defineType({
  name: "audio.player@1",
  names: { one: "Player", several: "Players" },
  description: "Plays an audio file or an internet radio station",
  inputs: whatPlays,
  outputs: {
    audio: { portType: "stream", valueType: played, name: "Audio", description: "What is played. Link it to a browser or a speaker group" },
    isPlaying: { portType: "state", valueType: "boolean@1", name: "Playing", description: "Whether it is playing" },
    isWaiting: { portType: "state", valueType: "boolean@1", name: "Waiting", description: "Whether it has been started, and begins when its audio is linked to something that plays it" },
    _preview: { portType: "stream", valueType: played, name: "Preview", description: "The same, played once from its beginning for the browser that listens to it, and for nobody else" },
    finished: { portType: "event", name: "Finished", description: "It has been played to its end" },
    ...whatPlays,
  },
  calls: {
    play: { name: "Play", description: "Plays it from its beginning" },
    stop: { name: "Stop", description: "Stops it" },
    rename: { name: "Rename", arguments: { name: nameArgument }, forAdministrators: true },
    remove: { name: "Remove", forAdministrators: true },
  },
});

export const audioFile = defineType({
  name: "audio.file@1",
  names: { one: "Audio file", several: "Audio files" },
  description: "An audio file that has been uploaded, which a player plays",
  outputs: {
    seconds: { portType: "state", valueType: { type: "number@1", unit: "s" }, name: "Length", description: "How long it is" },
    bytes: { portType: "state", valueType: { type: "number@1", unit: "B" }, name: "Size", description: "How large the file is" },
    format: { portType: "state", valueType: text, name: "Format", description: "The type of the file, such as wav or mp3" },
  },
  calls: { rename: { name: "Rename", arguments: { name: nameArgument }, forAdministrators: true }, remove: { name: "Remove", forAdministrators: true } },
});

/** In percent. The volume of `audio` during announcements, until an administrator sets another one. */
export const usualAnnouncementVolume = 10;
export const audioSettings = defineType({
  name: "audio.settings@1",
  isSystem: true,
  description: "How audio is played in all browsers",
  config: {
    announcementVolume: { valueType: { type: "number@1", min: 0, max: 100, unit: "%" }, default: usualAnnouncementVolume, name: "Volume during announcements", description: "The volume of what is played on Audio, such as music, while an announcement is played" },
  },
});
export const settingsId = "audio/settings";

/** What the page asks for, which belongs to no single object. */
export const audioManager = defineType({
  name: "audio.manager@1",
  isSystem: true,
  description: "Makes speaker groups, players and the rest, for the page Audio and the flow editor",
  inputs: { upload: { portType: "stream", valueType: "bytes@1", severalSenders: true, name: "Upload", description: "The content of an audio file. The format has the ID that `upload` gave" } },
  outputs: { hasDecoder: { portType: "state", valueType: "boolean@1", name: "Has ffmpeg", description: "Whether there is a decoder for other files than WAV, and for internet radio" } },
  calls: {
    makeSpeakerGroup: { name: "Make a speaker group", arguments: { name: nameArgument, members: { valueType: ids, optional: true } }, result: text, forAdministrators: true },
    makeGlobalPushToTalk: { name: "Make a global push to talk", arguments: { name: nameArgument }, result: text, forAdministrators: true },
    makePlayer: { name: "Make a player", arguments: { name: nameArgument }, result: text, forAdministrators: true },
    upload: { name: "Upload", description: "Gives the ID for a file that is to be sent", arguments: { fileName: { valueType: text }, bytes: { valueType: "number@1" } }, result: text, forAdministrators: true },
    saveFile: { name: "Save a file", description: "Waits for the file that is sent with the ID, and saves it. Gives the ID of the audio file", arguments: { upload: { valueType: text } }, result: text, forAdministrators: true },
  },
});

/** The ID of the group with all browsers, which the plugin makes itself. */
export const allBrowsersId = "all-browsers";
export const managerId = "audio/manager";
/** In bytes. Audio files are in every backup, so a long recording does not belong here. */
export const largestFile = 50 * 1024 * 1024;
