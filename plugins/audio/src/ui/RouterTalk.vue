<script setup lang="ts">
/** The button of a global push to talk, for this browser: what is said while it is held goes to the router, which plays the reply here. It also says who else is talking. */
import { computed } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { beginTalking, browserAudio, browserState, endTalking, hasMicrophone } from "./browser-audio.ts";
import PushToTalkButton from "./PushToTalkButton.vue";

const { id, isCompact = false } = defineProps<{ id: string; /** On a card, where the button takes all the space. */ isCompact?: boolean }>();
const f1 = useF1();
const router = f1.subscribe(id) as Subscription<LiveObject | undefined>;
const value = (output: string) => router.data?.outputs[output]?.value;
const mine = `${f1.name}/sound`;
const isMine = computed(() => browserAudio.router === id);
const device = computed(() => String(value("device") ?? ""));
const other = f1.subscribe({ type: "audio.browser@1" }, ["name"]) as unknown as Subscription<Record<string, LiveObject> | undefined>;
const deviceName = computed(() => other.data?.[device.value]?.name ?? "Another browser");

const activity = computed(() => {
  if (value("isActive") === true && device.value !== mine) return `${deviceName.value} is talking`;
  if (value("isReplying") === true) return device.value === mine ? "Playing the reply" : `Playing the reply in ${deviceName.value}`;
  return undefined;
});
const cannot = computed(() => {
  if (!router.data) return "It is not there any more";
  if (!hasMicrophone) return "This browser gives its microphone only to a page with HTTPS";
  if (browserState.value === "other-tab") return "Another tab of this browser has the audio";
  return undefined;
});
const begin = () => beginTalking({ router: id, start: () => f1.call(`${id}:calls.start`, { device: mine }) });
</script>

<template>
  <div class="talk" :class="{ compact: isCompact }" data-own-pointer>
    <PushToTalkButton :is-disabled="cannot !== undefined" :is-opening="isMine && browserAudio.isOpening" :is-talking="isMine && browserAudio.isTalking" :loudness="browserAudio.loudness" @begin="begin" @end="endTalking" />
    <span v-if="cannot">{{ cannot }}</span>
    <span v-else-if="activity" role="status">{{ activity }}</span>
    <span v-else-if="isMine && browserAudio.problem" class="problem" role="alert">{{ browserAudio.problem }}</span>
  </div>
</template>

<style scoped>
.talk {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
}

span {
  color: var(--f1-quiet);
}

.problem {
  color: var(--f1-bad);
}

.compact {
  align-items: stretch;
  flex-direction: column;
  flex-wrap: nowrap;
  gap: var(--f1-step);
  height: 100%;
}

.compact > :deep(button) {
  flex: 1;
  justify-content: center;
  min-height: 0;
  width: 100%;
}

.compact span {
  font-size: var(--f1-text-small);
  overflow: hidden;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
