<script setup lang="ts">
/**
 * What the page provides for `VideoPicture` of the SDK. It receives only while it is seen, and begins again by itself when the stream has ended. A moving picture can stand still without
 * anybody noticing, so it says when nothing new has come for a while.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { F1Error, type IncomingStream, type StreamFormat } from "@f1/sdk";
import { ProgressText, useF1 } from "@f1/sdk/vue";
import IconButton from "./IconButton.vue";
import { canPlayParts, playParts, playPictures, type VideoPlayer, type VideoProblem } from "./video-players.ts";

const { address, label } = defineProps<{ address: string; label: string }>();
const f1 = useF1();

const pictures: StreamFormat = { video: "mjpeg" };
const parts: StreamFormat = { video: "fmp4" };
/** In milliseconds, between two attempts. The last is used from then on. */
const pauses = [1000, 2000, 5000, 10_000];
/** In milliseconds. After so long without anything new, a picture is said to be old. A part of a video can last for several seconds. */
const oldAfter: Readonly<Record<string, number>> = { mjpeg: 5000, fmp4: 15_000 };

const place = useTemplateRef("place");
const image = useTemplateRef("image");
const video = useTemplateRef("video");
const format = ref<string>();
const hasPicture = ref(false);
const problem = ref<string>();
/** In seconds, when nothing new comes. */
const age = ref<number>();
const isMuted = ref(true);
const hasSound = ref(false);

const isInView = ref(false);
const isPageSeen = ref(!document.hidden);
const isSeen = computed(() => isInView.value && isPageSeen.value);

/** What is received now. Each attempt is another one, so that what comes late from an earlier one changes nothing. */
interface Attempt {
  isOver: boolean;
  stream?: IncomingStream;
  player?: VideoPlayer;
  timer?: ReturnType<typeof setTimeout>;
}
let current: Attempt | undefined;
let failures = 0;
/** Set when this browser cannot play what the source sends as a video. */
let onlyPictures = false;
let latest = 0;

function end() {
  const ended = current;
  current = undefined;
  if (!ended) return;
  ended.isOver = true;
  clearTimeout(ended.timer);
  ended.player?.stop();
  ended.stream?.close();
}

async function begin() {
  end();
  const attempt: Attempt = (current = { isOver: false });
  const again = (reason: string | undefined, pause: number) => {
    if (attempt.isOver) return;
    problem.value = reason;
    end();
    current = { isOver: false, timer: setTimeout(begin, pause) };
  };
  const nextPause = () => pauses[Math.min(failures++, pauses.length - 1)]!;
  let stream: IncomingStream;
  try {
    stream = await f1.receiveStream(address, canPlayParts && !onlyPictures ? [parts, pictures] : [pictures]);
  } catch (error) {
    return again(wordsFor(error), nextPause());
  }
  if (attempt.isOver) return stream.close();
  attempt.stream = stream;
  format.value = String(stream.format.video);
  hasSound.value = false;
  // The element for the format is there after the next drawing.
  await nextTick();
  if (attempt.isOver) return;
  const listeners = {
    shown() {
      if (attempt.isOver) return;
      latest = performance.now();
      failures = 0;
      hasPicture.value = true;
      problem.value = age.value = undefined;
    },
    failed(reason: VideoProblem) {
      if (reason === "codec" && !onlyPictures) {
        onlyPictures = true;
        return again(undefined, 0);
      }
      again("The picture cannot be shown in this browser", nextPause());
    },
  };
  attempt.player = format.value === "fmp4" ? playParts(stream, video.value!, listeners) : playPictures(stream, image.value!, listeners);
  stream.onClosed(() => again("The video has stopped", nextPause()));
}

function wordsFor(error: unknown): string {
  const code = error instanceof F1Error ? error.code : undefined;
  if (code === "offline") return "It does not answer";
  if (code === "not-found") return "There is no video here";
  if (code === "no-format") return "This browser cannot show the video";
  return error instanceof Error ? error.message : String(error);
}

function reset() {
  end();
  failures = 0;
  hasPicture.value = false;
  problem.value = age.value = undefined;
}
watch([isSeen, () => address], ([seen, now], [, before]) => {
  if (now !== before) {
    onlyPictures = false;
    reset();
  }
  if (seen) void begin();
  else reset();
});

const clock = setInterval(() => {
  const silent = performance.now() - latest;
  age.value = hasPicture.value && problem.value === undefined && silent > (oldAfter[format.value ?? ""] ?? 5000) ? Math.round(silent / 1000) : undefined;
}, 1000);
const seePage = () => (isPageSeen.value = !document.hidden);
const observer = new IntersectionObserver((entries) => (isInView.value = entries.at(-1)!.isIntersecting));
onMounted(() => {
  document.addEventListener("visibilitychange", seePage);
  observer.observe(place.value!);
});
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", seePage);
  observer.disconnect();
  clearInterval(clock);
  end();
});

/** Only an element with a track of sound can be turned up. Browsers tell it in different ways. */
function findSound() {
  const element = video.value as (HTMLVideoElement & { mozHasAudio?: boolean; webkitAudioDecodedByteCount?: number; audioTracks?: { length: number } }) | null;
  hasSound.value = element?.mozHasAudio === true || (element?.webkitAudioDecodedByteCount ?? 0) > 0 || (element?.audioTracks?.length ?? 0) > 0;
}
</script>

<template>
  <figure ref="place" class="video-picture" data-frame :class="{ old: problem !== undefined || age !== undefined }">
    <video v-if="format === 'fmp4'" v-show="hasPicture" ref="video" :muted="isMuted" autoplay playsinline :aria-label="label" @timeupdate="findSound" />
    <img v-else-if="format === 'mjpeg'" v-show="hasPicture" ref="image" :alt="label" draggable="false" />
    <figcaption v-if="problem !== undefined" class="note" role="alert">{{ problem }}</figcaption>
    <figcaption v-else-if="!hasPicture && isSeen" class="note waiting"><ProgressText text="Connecting" /></figcaption>
    <figcaption v-else-if="age !== undefined" class="note" role="status">The picture is {{ age }} s old</figcaption>
    <span v-if="hasPicture && hasSound" class="sound"><IconButton :icon="isMuted ? 'sound-off' : 'sound-on'" :label="isMuted ? `Turn on the sound of ${label}` : `Turn off the sound of ${label}`" :title="isMuted ? 'Turn on the sound' : 'Turn off the sound'" @click="isMuted = !isMuted" /></span>
  </figure>
</template>

<style scoped>
.video-picture {
  background: var(--f1-surface);
  border-radius: var(--f1-radius);
  height: 100%;
  margin: 0;
  overflow: hidden;
  position: relative;
  width: 100%;
}

video,
img {
  display: block;
  height: 100%;
  object-fit: contain;
  width: 100%;
}

/* What is not the present must not look as if it were. */
.old :is(video, img) {
  opacity: 0.45;
}

.note {
  align-items: center;
  background: var(--f1-card);
  border-radius: var(--f1-radius);
  bottom: calc(var(--f1-step) * 2);
  color: var(--f1-text);
  display: flex;
  font-size: var(--f1-text-small);
  left: calc(var(--f1-step) * 2);
  max-width: calc(100% - var(--f1-step) * 4);
  box-sizing: border-box;
  padding: var(--f1-step) calc(var(--f1-step) * 2);
  position: absolute;
}

.sound {
  background: var(--f1-card);
  border-radius: var(--f1-radius);
  position: absolute;
  right: calc(var(--f1-step) * 2);
  top: calc(var(--f1-step) * 2);
}
</style>
