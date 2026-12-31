<script setup lang="ts">
/**
 * Is always on the page, and is therefore what makes this browser a microphone and a speaker for as long as the user has turned that on. The icon in the top bar, with the button
 * that is held to talk, is only there then.
 */
import { Icon, ToolTemplate } from "@f1/sdk/vue";
import BrowserTalk from "./BrowserTalk.vue";
import { browserState, keepBrowserSound } from "./browser-sound.ts";
import { microphonePath } from "./drawings.ts";

keepBrowserSound();
</script>

<template>
  <ToolTemplate v-if="browserState === 'here' || browserState === 'other-tab'" title="Talk to flows">
    <template #icon><Icon :path="microphonePath" /></template>
    <template #default><BrowserTalk /></template>
  </ToolTemplate>
</template>
