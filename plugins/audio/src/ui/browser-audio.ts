import { computed, reactive, ref, watch } from "vue";
import { loudnessOf, openMicrophone, pageMixer, priorities, type Microphone } from "@f1/audio-sdk";
import { F1Error, type IncomingStream, type LiveObject, type OutgoingStream, type OutputState, type Subscription } from "@f1/sdk";
import { canOwnObjects, owningTab, useF1 } from "@f1/sdk/vue";
import { allBrowsersId, audioBrowser, usualAnnouncementVolume } from "../types/index.ts";

/** `here` when this tab has the audio of the browser, and `other-tab` when another tab of it has. */
export type BrowserState = "here" | "other-tab";

/** How it is with the audio in this tab, for whatever shows it. `keepBrowserAudio` is what changes it. */
export const browserAudio = reactive<{ isHere: boolean; isOpening: boolean; isTalking: boolean; isPlaying: boolean; /** Whether something receives the microphone, such as a flow that is linked to it. */ isUsed: boolean; loudness: number; /** The ID of the router that the button is held for, or was held for last. Missing when it is the button of the browser itself. */ router?: string; problem?: string }>({ isHere: false, isOpening: false, isTalking: false, isPlaying: false, isUsed: false, loudness: 0 });
export const browserState = computed<BrowserState>(() => (browserAudio.isHere ? "here" : "other-tab"));
/** What the object of this browser is called, also when another tab has the audio. */
export const browserName = ref("");
/** A browser gives the microphone only to a page with HTTPS, or on the computer that F1 runs on. Without it, this browser only plays. */
export const hasMicrophone = globalThis.isSecureContext && navigator.mediaDevices !== undefined;

/** Who receives what is said. A router has a stream of its own, from `_routedMicrophone` with its ID in the format, so that nobody else gets what is said to it. */
const receivers = new Set<OutgoingStream>();
const routerOf = ({ format }: OutgoingStream) => format.router as string | undefined;
let tellTalking: (isTalking: boolean) => void = () => {};
const tellUsed = () => (browserAudio.isUsed = [...receivers].some((stream) => routerOf(stream) === undefined));

/** What is said while the button is held once. */
interface Talk {
  readonly microphone: Promise<Microphone>;
  readonly router: string | undefined;
  /** Finished when what was said before the router answered has been sent. Fails when the router refused. */
  readonly ready: Promise<void>;
}
let talk: Talk | undefined;

export interface Destination {
  /** The ID of the router that gets it. */
  readonly router: string;
  /** Asks the router. Finished when it receives. */
  start(): Promise<unknown>;
}

const sendTo = (router: string | undefined, data: Uint8Array, isEnd = false) => receivers.forEach((stream) => routerOf(stream) === router && stream.send(data, { isEnd }));

/**
 * The button is held. What is said goes to whoever receives the microphone, from when it is open, or only to a router. What is said before the router has answered is kept, so that
 * the first word is not lost. When it refuses, the microphone is closed again.
 */
export async function beginTalking(destination?: Destination): Promise<void> {
  if (talk || !browserAudio.isHere || !hasMicrophone) return;
  browserAudio.problem = undefined;
  browserAudio.isOpening = true;
  const router = (browserAudio.router = destination?.router);
  let kept: Uint8Array[] | undefined = destination && [];
  const microphone = openMicrophone({
    onSound(data) {
      browserAudio.loudness = loudnessOf(data);
      if (kept) kept.push(data);
      else sendTo(router, data);
    },
  });
  const ready = Promise.resolve(destination?.start()).then(() => {
    for (const data of kept ?? []) sendTo(router, data);
    kept = undefined;
  });
  const mine: Talk = (talk = { microphone, router, ready });
  try {
    await Promise.all([microphone, ready]);
    if (talk !== mine) return;
    browserAudio.isTalking = true;
    tellTalking(true);
  } catch (error) {
    // Also when the button has been let go of, since what was said has reached nobody.
    browserAudio.problem = problemOf(error);
    if (talk === mine) await endTalking();
  } finally {
    if (talk === mine || !talk) browserAudio.isOpening = false;
  }
}

/** The button is let go of, perhaps before the microphone was open. Finished when all that was said has been sent. */
export async function endTalking(): Promise<void> {
  const ending = talk;
  if (!ending) return;
  talk = undefined;
  browserAudio.isOpening = browserAudio.isTalking = false;
  tellTalking(false);
  await ending.microphone.then((each) => each.stop(), () => {});
  const isSent = await ending.ready.then(() => true, () => false);
  if (isSent) sendTo(ending.router, new Uint8Array(), true);
}

/**
 * Makes this browser an object with a microphone and a speaker, for as long as the page is open. Call it in `setup` of something that is always on the page, once. The
 * user is not asked: the browser itself asks for the microphone when the button is held for the first time.
 *
 * Only the tab that `owningTab` chooses does it, until it is closed.
 */
export function keepBrowserAudio(): void {
  const f1 = useF1();
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  watch(() => `${me.data?.name ?? f1.name}, sound`, (now) => (browserName.value = now), { immediate: true });
  const mixer = pageMixer();
  const everywhere = f1.subscribe(`audio/${allBrowsersId}:outputs.announcementVolume`) as Subscription<OutputState | undefined>;
  watch(() => Number(everywhere.data?.value ?? usualAnnouncementVolume), (percent) => mixer.setLoweredVolume(percent / 100), { immediate: true });
  mixer.onChange(() => (browserAudio.isPlaying = priorities.some(mixer.isActive)));

  function announce() {
    const object = f1.announce("sound", {
      type: [audioBrowser],
      name: browserName.value,
      // Without a value, it says that there is no microphone.
      outputs: hasMicrophone ? { isTalking: { value: false } } : {},
      onStreamInput: Object.fromEntries(priorities.map((priority) => [priority, (stream: IncomingStream) => mixer.playLink(stream, priority)])),
      onStreamOutput: { microphone: addReceiver, _routedMicrophone: addReceiver },
    });
    if (hasMicrophone) tellTalking = (isTalking) => object.patch({ outputs: { isTalking: { value: isTalking } } });
    rename = (now) => object.patch({ name: now });
  }
  function addReceiver(stream: OutgoingStream) {
    if (!hasMicrophone) throw new F1Error("not-allowed", `${browserName.value} has no microphone, since its page was opened without HTTPS`);
    receivers.add(stream);
    tellUsed();
    stream.onClosed(() => {
      receivers.delete(stream);
      tellUsed();
    });
  }
  let rename: (name: string) => void = () => {};
  watch(browserName, (now) => rename(now));

  if (!canOwnObjects) return;
  void owningTab().then(() => {
    announce();
    browserAudio.isHere = true;
  });
}

export const problemOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
