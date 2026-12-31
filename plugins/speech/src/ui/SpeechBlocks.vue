<script setup lang="ts">
/** What the flow editor lists among its blocks: a new text to speech, a new speech to text, and the microphone and the speaker of this browser. */
import { NewNodeTemplate } from "@f1/flow-sdk";
import { useF1 } from "@f1/sdk/vue";
import { browserName, browserState } from "./browser-sound.ts";
import { loudspeakerPath, microphonePath, speechPath } from "./drawings.ts";
import { freeName, useSpeech } from "./use-speech.ts";
import { useStudio } from "./use-studio.ts";

const f1 = useF1();
const studio = useStudio();
const { ready, speakers, listeners } = useSpeech();

async function makeSpeaker() {
  await ready;
  const name = freeName("Text to speech", speakers.value);
  // The rest is chosen beside the flow, and seldom linked.
  return { id: await studio.makeSpeaker(name), name, shown: ["calls.say", "calls.stop"], hidden: ["inputs.model", "inputs.voice", "inputs.style", "inputs.language"] };
}
async function makeListener() {
  await ready;
  const name = freeName("Speech to text", listeners.value);
  return { id: await studio.makeListener(name), name, hidden: ["inputs.model", "outputs.model", "calls.rename"] };
}
/** It is there already, unless another tab has the sound, and then that one has made it. */
const thisBrowser = async () => ({ id: `${f1.name}/sound`, name: browserName.value });
</script>

<template>
  <NewNodeTemplate title="Text to speech" description="Says the texts that it is given, with the voice that you choose" category="Audio" :picture="speechPath" :make="makeSpeaker" />
  <NewNodeTemplate title="Speech to text" description="Writes what is said in the sound that it is given" category="Audio" :picture="microphonePath" :make="makeListener" />
  <NewNodeTemplate v-if="browserState !== 'impossible'" title="This browser" description="The speaker and the microphone of the browser that you use now" category="Audio" :picture="loudspeakerPath" :make="thisBrowser" />
</template>
