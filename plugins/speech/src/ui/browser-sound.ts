import { computed, reactive, watch } from "vue";
import type { IncomingStream, LiveObject, OutgoingStream, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { speechBrowser } from "../types/index.ts";
import { rememberedInBrowser } from "./remembered.ts";
import { loudnessOf, openMicrophone, recordedRate, type Microphone } from "./sound-in.ts";
import { playStream, type Playing } from "./sound-out.ts";
import { problemOf } from "./use-studio.ts";

/** Whether the user has turned this browser on as a microphone and a speaker. All its tabs know it. */
export const browserChoice = rememberedInBrowser("browser", { isOn: false });

/**
 * `off`, `here` when this tab is the microphone and the speaker, and `other-tab` when another tab of the browser is. `impossible` is for a page without HTTPS, where a
 * browser gives no microphone.
 */
export type BrowserState = "off" | "here" | "other-tab" | "impossible";

/** How it is with the sound in this tab, for whatever shows it. `keepBrowserSound` is what changes it. */
export const browserSound = reactive<{ isHere: boolean; isOpening: boolean; isTalking: boolean; isPlaying: boolean; loudness: number; problem?: string }>({ isHere: false, isOpening: false, isTalking: false, isPlaying: false, loudness: 0 });
export const browserState = computed<BrowserState>(() => (!canHaveSound ? "impossible" : !browserChoice.value.isOn ? "off" : browserSound.isHere ? "here" : "other-tab"));
const canHaveSound = globalThis.isSecureContext && "locks" in navigator && navigator.mediaDevices !== undefined;

const receivers = new Set<OutgoingStream>();
let microphone: Promise<Microphone> | undefined;
let tellTalking: (isTalking: boolean) => void = () => {};

/** The button is held. What is said goes to whoever receives the microphone, from when it is open. */
export async function beginTalking(): Promise<void> {
  if (microphone || browserState.value !== "here") return;
  browserSound.problem = undefined;
  browserSound.isOpening = true;
  const opening = openMicrophone({ onSound(data) {
    browserSound.loudness = loudnessOf(data);
    receivers.forEach((stream) => stream.send(data));
  } });
  microphone = opening;
  try {
    await opening;
    if (microphone !== opening) return;
    browserSound.isTalking = true;
    tellTalking(true);
  } catch (error) {
    if (microphone !== opening) return;
    microphone = undefined;
    browserSound.problem = problemOf(error);
  } finally {
    if (microphone === opening || microphone === undefined) browserSound.isOpening = false;
  }
}

/** The button is let go of, perhaps before the microphone was open. */
export async function endTalking(): Promise<void> {
  const opened = microphone;
  if (!opened) return;
  microphone = undefined;
  browserSound.isOpening = browserSound.isTalking = false;
  tellTalking(false);
  await opened.then((each) => each.stop(), () => {});
  for (const stream of receivers) stream.send(new Uint8Array(), { isEnd: true });
}

/**
 * Makes this browser an object with a microphone and a speaker, for as long as its user has it turned on and the page is open. Call it in `setup` of something that is
 * always on the page, once.
 *
 * All tabs of a browser are the same client, and F1 closes the connection of a tab when another one announces something. Only one tab therefore does it, and it has a lock
 * until it is closed, also when the user turns the sound off meanwhile.
 */
export function keepBrowserSound(): void {
  const f1 = useF1();
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  const name = computed(() => `${me.data?.name ?? f1.name}, sound`);
  let isAsking = false;

  function announce() {
    const object = f1.announce("sound", {
      type: [speechBrowser],
      name: name.value,
      outputs: { isTalking: { value: false } },
      onStreamInput: { speaker: receive },
      onStreamOutput: {
        microphone(stream) {
          receivers.add(stream);
          stream.onClosed(() => receivers.delete(stream));
        },
      },
    });
    tellTalking = (isTalking) => object.patch({ outputs: { isTalking: { value: isTalking } } });
    const stopNaming = watch(name, (now) => object.patch({ name: now }));
    return () => {
      stopNaming();
      void endTalking();
      tellTalking = () => {};
      object.remove();
    };
  }

  function receive(stream: IncomingStream) {
    const playing: Playing = playStream(stream, (stream.format as { sampleRate?: number }).sampleRate ?? recordedRate, { isLive: true });
    browserSound.isPlaying = true;
    void playing.ended.then(() => (browserSound.isPlaying = false));
  }

  function takeOver() {
    if (isAsking || !canHaveSound) return;
    isAsking = true;
    void navigator.locks.request("f1.speech.sound", async () => {
      let stop: (() => void) | undefined;
      watch(() => browserChoice.value.isOn, (isOn) => {
        stop?.();
        stop = isOn ? announce() : undefined;
        browserSound.isHere = isOn;
      }, { immediate: true });
      // Until the page is closed.
      await new Promise(() => {});
    });
  }
  watch(() => browserChoice.value.isOn, (isOn) => isOn && takeOver(), { immediate: true });
}
