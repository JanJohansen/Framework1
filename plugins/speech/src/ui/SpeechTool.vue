<script setup lang="ts">
/**
 * Is always on the page, and is therefore what makes this browser a microphone and a speaker, and follows the names of the voices. The icon in the top bar, with the button that is held to talk, is only there while
 * something uses the microphone, such as a flow.
 */
import { Icon, ToolTemplate } from "@f1/sdk/vue";
import BrowserTalk from "./BrowserTalk.vue";
import { browserSound, keepBrowserSound } from "./browser-sound.ts";
import { microphonePath } from "./drawings.ts";
import { keepVoiceNames } from "./voice-names.ts";

keepBrowserSound();
keepVoiceNames();
</script>

<template>
  <ToolTemplate v-if="browserSound.isUsed" title="Talk to flows">
    <template #icon><Icon :path="microphonePath" /></template>
    <template #default><BrowserTalk /></template>
  </ToolTemplate>
</template>
