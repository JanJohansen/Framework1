<script setup lang="ts">
/** The entry of the plugin in the navigation. It is always there, so it also tells the page about drafts, which stay while another view is open. */
import { NavigationTemplate, tellEditing } from "@f1/sdk/vue";
import { isAnyEdited } from "./drafts.ts";

tellEditing(isAnyEdited);
</script>

<template>
  <NavigationTemplate title="Dashboards">
    <template #icon>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 4h7v9H4zM14 4h6v5h-6zM14 12h6v8h-6zM4 16h7v4H4z" />
      </svg>
    </template>
  </NavigationTemplate>
</template>
