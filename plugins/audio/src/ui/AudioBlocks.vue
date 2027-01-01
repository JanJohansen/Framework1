<script setup lang="ts">
/** What the flow editor lists among its blocks: this browser, all browsers, and what is made for a flow. */
import { NewNodeTemplate } from "@f1/flow-sdk";
import { useF1 } from "@f1/sdk/vue";
import { allBrowsersId } from "../types/index.ts";
import { browserName } from "./browser-audio.ts";
import { loudspeakerPath, microphonePath, playerPath, speakerGroupPath } from "./drawings.ts";
import { freeName, useAudio } from "./use-audio.ts";

const f1 = useF1();
const audio = useAudio();
const ofGroup = { hidden: ["calls.change", "calls.remove"] };

/** It is there already, unless another tab has the audio, and then that one has made it. */
const thisBrowser = async () => ({ id: `${f1.name}/sound`, name: browserName.value });
const allBrowsers = async () => ({ id: `audio/${allBrowsersId}`, name: "All browsers", ...ofGroup });
async function makeGroup() {
  await audio.ready;
  const name = freeName("Speaker group", audio.groups.value);
  return { id: await audio.makeSpeakerGroup(name), name, ...ofGroup };
}
async function makePlayer() {
  await audio.ready;
  const name = freeName("Player", audio.players.value);
  // What it plays is chosen beside the flow, and seldom linked.
  return { id: await audio.makePlayer(name), name, shown: ["calls.play", "calls.next", "calls.stop"], hidden: [...["folder", "source", "isRepeated", "isShuffled", "hasAutoplay"].flatMap((port) => [`inputs.${port}`, `outputs.${port}`]), "calls.rename", "calls.remove"] };
}
async function makePushToTalk() {
  await audio.ready;
  const name = freeName("Push to talk", audio.routers.value);
  return { id: await audio.makeGlobalPushToTalk(name), name, hidden: ["outputs.device", "outputs.isActive", "outputs.isReplying", "calls.start", "calls.stop", "calls.rename", "calls.remove"] };
}
</script>

<template>
  <NewNodeTemplate title="This browser" description="The speaker and the microphone of the browser that you use now" category="Audio" :picture="loudspeakerPath" :make="thisBrowser" />
  <NewNodeTemplate title="All browsers" description="Plays audio in every browser that is connected" category="Audio" :picture="speakerGroupPath" :make="allBrowsers" />
  <NewNodeTemplate title="Speaker group" description="Plays audio in the browsers that you choose" category="Audio" :picture="speakerGroupPath" :make="makeGroup" />
  <NewNodeTemplate title="Global push to talk" description="One button that works in every browser, and plays the reply in the one that asked" category="Audio" :picture="microphonePath" :make="makePushToTalk" />
  <NewNodeTemplate title="Player" description="Plays audio files from a folder, or an internet radio station" category="Audio" :picture="playerPath" :make="makePlayer" />
</template>
