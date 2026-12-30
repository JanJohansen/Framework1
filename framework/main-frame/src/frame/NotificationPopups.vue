<script setup lang="ts">
/**
 * What has just happened, in the corner that the user has chosen. It is a row of its own above or below the view, which gets smaller meanwhile, so that nothing that the user works with
 * is covered. Put it beside the view in a column.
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
  <div class="popups" :class="[corner, { empty: shown.length === 0 }]" role="log" aria-label="New notifications">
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
  align-items: end;
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
  /* The view keeps most of the room, also on a phone. */
  max-height: 45%;
  overflow: auto;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 2.5);
}

/* It stays in the page, so that a screen reader notices what comes. */
.empty {
  padding: 0;
}

.popups > .notification {
  flex: 0 1 24rem;
}

.top-left,
.top-right {
  align-items: start;
  order: -1;
}

.bottom-right,
.top-right {
  justify-content: end;
}
</style>
