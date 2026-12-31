<script setup lang="ts">
/**
 * Is always on the page, and is therefore what makes this browser a microphone and a speaker, and subscribes to the names of the audio files. The icon in the top bar, with the button that is held to talk, is only there while something is linked to the
 * microphone, such as a flow. A router has a button of its own.
 */
import { Icon, ToolTemplate } from "@f1/sdk/vue";
import BrowserTalk from "./BrowserTalk.vue";
import { browserAudio, keepBrowserAudio } from "./browser-audio.ts";
import { microphonePath } from "./drawings.ts";
import { keepFileNames } from "./file-names.ts";

keepBrowserAudio();
keepFileNames();
</script>

<template>
  <ToolTemplate v-if="browserAudio.isUsed" title="Push to talk">
    <template #icon><Icon :path="microphonePath" /></template>
    <template #default><BrowserTalk /></template>
  </ToolTemplate>
</template>
