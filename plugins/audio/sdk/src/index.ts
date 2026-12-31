/** What another plugin uses to record and to play in a browser, and to have the same button for it. The Audio plugin provides what the template shows. */
import type { IncomingStream } from "@f1/sdk";
import { defineTemplate } from "@f1/sdk/vue";
import { formatOf, type Playing, type Priority } from "./mixer.ts";
import { pageMixer } from "./speaker.ts";

export { createMixer, longestWaiting, priorities, usualLoweredVolume, type Mixer, type Playing, type Priority, type SampleFormat, type Speaker, type Track } from "./mixer.ts";
export { loudnessOf, openMicrophone, readSoundFile, recordedRate, toSamples, type Microphone, type MicrophoneOptions, type RecordedSound } from "./recording.ts";
export { joinedPieces, pageMixer } from "./speaker.ts";

/**
 * Plays a stream with one sound in this browser, such as an answer that is read aloud. The format has the sample rate, and the number of channels when there are several. It is an announcement
 * unless something else is said, so it lowers music, waits for other announcements, and is muted by an alarm.
 */
export const playSound = (stream: IncomingStream, priority: Priority = "announcement"): Playing => pageMixer().playSound(stream, priority, formatOf(stream));

/**
 * The button "Push to talk", which does something for as long as it is held, with the mouse, a finger or the space bar. Whoever uses it opens the microphone, and says how it is:
 *
 *     <PushToTalkButton :is-opening="isOpening" :is-talking="isTalking" :loudness="loudness" @begin="begin" @end="end" />
 *
 * `useIsOffered(PushToTalkButton)` tells whether the plugin Audio is there.
 */
export const PushToTalkButton = defineTemplate<{
  /** It is held, but the microphone is not open yet. */
  isOpening?: boolean;
  isTalking?: boolean;
  /** From 0 to 1, as from `loudnessOf`. The button glows with it, so that one sees that the microphone works. */
  loudness?: number;
  isDisabled?: boolean;
  onBegin?: () => void;
  onEnd?: () => void;
}>("audio.push-to-talk@1");
