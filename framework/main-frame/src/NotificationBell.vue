<script setup lang="ts">
/** The bell in the footer. Its colour is that of the most serious notification there is, and it opens a window with all of them. */
import { computed, ref, useId, useTemplateRef } from "vue";
import NotificationItem from "./NotificationItem.vue";
import type { Notifications } from "./use-notifications.ts";

const { notifications } = defineProps<{ notifications: Notifications; hasCenter: boolean }>();
/** Where the popups are. */
const corner = defineModel<string>("corner", { required: true });

const id = useId();
const place = useTemplateRef("place");
const isOpen = ref(false);
const highest = computed(() => notifications.current.value[0]?.level);
const count = computed(() => notifications.current.value.length);
const title = computed(() => (count.value === 0 ? "No notifications" : `${count.value} ${count.value === 1 ? "notification" : "notifications"}, the highest level is ${highest.value!.name.toLowerCase()}`));
const close = () => place.value?.hidePopover();
defineExpose({ open: () => place.value?.showPopover() });
</script>

<template>
  <span class="bell">
    <button type="button" class="quiet" data-own-look :popovertarget="id" :title="title" :aria-label="title" :data-level="highest?.value" :style="highest && { color: `var(${highest.colour})` }">
      <svg viewBox="0 0 24 24" width="18" height="18" :fill="highest ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15L6 16.500M10 20.500a2.200 2.200 0 0 0 4 0" /></svg>
      <span v-if="count > 0">{{ count }}</span>
    </button>
    <div :id="id" ref="place" popover class="window" role="dialog" aria-label="Notifications" @toggle="isOpen = ($event as ToggleEvent).newState === 'open'">
      <template v-if="isOpen">
        <h2>Current notifications</h2>
        <p v-if="count === 0">No current notifications.</p>
        <NotificationItem v-for="each in notifications.current.value" :key="each.id" :notification="each" :refusal="notifications.refusals[each.id]" @close="notifications.close(each.id)" @followed="close" />
        <footer>
          <a v-if="hasCenter" href="#/notifications" @click="close">Notification center</a>
          <label>Popups <select v-model="corner">
            <option value="bottom-right">Lower right</option>
            <option value="bottom-left">Lower left</option>
            <option value="top-right">Upper right</option>
            <option value="top-left">Upper left</option>
          </select></label>
        </footer>
      </template>
    </div>
  </span>
</template>

<style scoped>
.bell > button {
  align-items: center;
  background: none;
  border: none;
  color: var(--f1-quiet);
  cursor: pointer;
  display: flex;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  gap: 0.25rem;
  justify-content: center;
  min-height: 1.6rem;
  min-width: 2rem;
  padding: 0 0.3rem;
}

.window {
  background: var(--f1-frame);
  border: 1px solid var(--f1-line);
  border-radius: 0.75rem;
  box-shadow: var(--f1-shadow-menu);
  box-sizing: border-box;
  color: var(--f1-text);
  font-size: 0.9rem;
  inset: auto 0.6rem 2.3rem auto;
  margin: 0;
  max-height: 70dvh;
  overflow: auto;
  padding: 0.75rem;
  position: fixed;
  width: min(26rem, calc(100vw - 1.2rem));
}

h2,
p {
  margin: 0 0 0.6rem;
}

.window > article {
  margin-bottom: 0.5rem;
}

.window footer {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  justify-content: space-between;
}

.window a {
  color: var(--f1-accent);
}

/* Large enough for a finger. */
@media (max-width: 700px), (pointer: coarse) {
  .bell > button {
    min-height: 2.75rem;
    min-width: 2.75rem;
  }
}

@media (max-width: 700px) {
  .window {
    bottom: 6.5rem;
  }
}
</style>
