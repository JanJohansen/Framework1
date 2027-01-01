<script setup lang="ts">
/** What the flow editor lists among its blocks: a new text to speech, and a new speech to text. */
import { NewNodeTemplate } from "@f1/flow-sdk";
import { microphonePath, speechPath } from "./drawings.ts";
import { freeName, useSpeech } from "./use-speech.ts";
import { useStudio } from "./use-studio.ts";

const studio = useStudio();
const { ready, speaking, hearing } = useSpeech();

async function makeTextToSpeech() {
  await ready;
  const name = freeName("Text to speech", speaking.value);
  // The rest is chosen beside the flow, and seldom linked.
  return { id: await studio.makeTextToSpeech(name), name, shown: ["calls.say", "calls.stop", "outputs.modelState"], hidden: ["inputs.model", "inputs.voice", "inputs.style", "inputs.language"] };
}
async function makeSpeechToText() {
  await ready;
  const name = freeName("Speech to text", hearing.value);
  return { id: await studio.makeSpeechToText(name), name, hidden: ["inputs.model", "outputs.model", "calls.rename"] };
}
</script>

<template>
  <NewNodeTemplate title="Text to speech" description="Says the texts that it is given, with the voice that you choose" category="Audio" :picture="speechPath" :make="makeTextToSpeech" />
  <NewNodeTemplate title="Speech to text" description="Writes what is said in the sound that it is given" category="Audio" :picture="microphonePath" :make="makeSpeechToText" />
</template>
