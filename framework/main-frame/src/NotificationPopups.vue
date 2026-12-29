<script setup lang="ts">
/** What has just happened, in the corner that the user has chosen. It lies on top of everything, also a dashboard that fills the screen. */
import { computed } from "vue";
import NotificationItem from "./NotificationItem.vue";
import type { Notifications } from "./use-notifications.ts";

const { notifications, corner } = defineProps<{ notifications: Notifications; corner: string }>();
const emit = defineEmits<{ showAll: [] }>();

/** More would cover the page. */
const most = 3;
const shown = computed(() => notifications.popups.value.slice(0, most));
const others = computed(() => notifications.popups.value.length - shown.value.length);
</script>

<template>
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
.popups {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-width: calc(100vw - 1.2rem);
  pointer-events: none;
  position: fixed;
  width: 24rem;
  z-index: 1000;
}

.popups > * {
  box-shadow: var(--f1-shadow-menu);
  pointer-events: auto;
}

/* Above the footer, which has the bell. */
.bottom-right {
  bottom: 2.3rem;
  right: 0.6rem;
}

.bottom-left {
  bottom: 2.3rem;
  left: 0.6rem;
}

.top-right {
  right: 0.6rem;
  top: 3.4rem;
}

.top-left {
  left: 0.6rem;
  top: 3.4rem;
}

.more {
  align-self: end;
}

/* The navigation is below the footer there. */
@media (max-width: 700px) {
  .bottom-right,
  .bottom-left {
    bottom: 6.5rem;
  }
}
</style>
