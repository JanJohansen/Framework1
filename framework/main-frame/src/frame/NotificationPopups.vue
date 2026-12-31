<script setup lang="ts">
/**
 * What has just happened, in the corner that the user has chosen. It lies over the view and takes no room from it, so that nothing moves when something comes or goes. Put it in the
 * element that the view fills, with `position: relative`: it then covers neither the footer nor the navigation.
 */
import { computed } from "vue";
import type { Notifications } from "@f1/sdk/vue";
import NotificationItem from "./NotificationItem.vue";

const { notifications, corner } = defineProps<{ notifications: Notifications; corner: string }>();
const emit = defineEmits<{ showAll: [] }>();

/** More would cover the page. */
const most = 3;
const shown = computed(() => notifications.popups.slice(0, most));
const others = computed(() => notifications.popups.length - shown.value.length);
</script>

<template>
  <!-- It stays in the page when it is empty, so that a screen reader notices what comes. -->
  <div class="popups" :class="corner" role="log" aria-label="New notifications">
    <NotificationItem
      v-for="each in shown"
      :key="each.id"
      :notification="each"
      :refusal="notifications.refusals[each.id]"
      @close="notifications.close(each.id)"
      @mouseenter="notifications.hold(each.id, true)"
      @mouseleave="notifications.hold(each.id, false)"
    />
    <button v-if="others > 0" type="button" class="more" @click="emit('showAll')">{{ others }} more</button>
  </div>
</template>

<style scoped>
/* What is beside and between them can be used as if they were not there. */
.popups {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 2);
  max-height: 100%;
  overflow: auto;
  padding: calc(var(--f1-step) * 2.5);
  pointer-events: none;
  position: absolute;
  width: min(26rem, 100%);
  /* Above everything that a view lays over itself. */
  z-index: 40;
}

.popups > * {
  flex: none;
  pointer-events: auto;
}

.popups > .notification {
  box-shadow: var(--f1-shadow-menu);
}

.more {
  align-self: end;
}

.top-left,
.top-right {
  top: 0;
}

.bottom-left,
.bottom-right {
  bottom: 0;
}

.top-left,
.bottom-left {
  left: 0;
}

.top-right,
.bottom-right {
  right: 0;
}
</style>
