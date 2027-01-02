<script setup lang="ts">
/** The bell in the footer, or in the top bar on a phone. The sign on it is that of the most serious notification there is, and it opens a window with all of them. */
import { computed, ref, useId, useTemplateRef } from "vue";
import { Icon, SeveritySign, type Notifications } from "@f1/sdk/vue";
import NotificationItem from "./NotificationItem.vue";

const { notifications } = defineProps<{ notifications: Notifications; hasCenter: boolean }>();
/** Where the popups are. */
const corner = defineModel<string>("corner", { required: true });

const id = useId();
const place = useTemplateRef("place");
const isOpen = ref(false);
const highest = computed(() => notifications.current[0]?.severity);
const count = computed(() => notifications.current.length);
const title = computed(() => (count.value === 0 ? "No notifications" : `${count.value} ${count.value === 1 ? "notification" : "notifications"}, the highest severity is ${highest.value!.name.toLowerCase()}`));
const close = () => place.value?.hidePopover();
defineExpose({ open: () => place.value?.showPopover() });
</script>

<template>
  <span class="bell">
    <button type="button" class="quiet" data-own-look :popovertarget="id" :title="title" :aria-label="title" :data-severity="highest?.value">
      <span class="with-sign"><Icon name="bell" /><span v-if="highest" class="sign"><SeveritySign :severity="highest.value" /></span></span>
      <span v-if="count > 0">{{ count }}</span>
    </button>
    <div :id="id" ref="place" popover class="window" role="dialog" aria-label="Notifications" @toggle="isOpen = ($event as ToggleEvent).newState === 'open'">
      <template v-if="isOpen">
        <h2>Current notifications</h2>
        <p v-if="count === 0">No current notifications.</p>
        <NotificationItem v-for="each in notifications.current" :key="each.id" :notification="each" :refusal="notifications.refusals[each.id]" @close="notifications.close(each.id)" @followed="close" />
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
  font-size: var(--f1-text-small);
  gap: calc(var(--f1-step) * 2);
  justify-content: center;
  min-height: 2rem;
  min-width: 2rem;
  padding: 0 var(--f1-step);
}

.with-sign {
  font-size: var(--f1-text-large);
  position: relative;
}

.sign {
  font-size: var(--f1-text-small);
  left: 50%;
  position: absolute;
  top: -0.25rem;
}

.window {
  background: var(--f1-frame);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-card-radius);
  box-shadow: var(--f1-shadow-menu);
  box-sizing: border-box;
  color: var(--f1-text);
  font-size: var(--f1-text-normal);
  inset: auto 0.6rem 2.6rem auto;
  margin: 0;
  max-height: 70dvh;
  overflow: auto;
  padding: calc(var(--f1-step) * 3);
  position: fixed;
  width: min(26rem, calc(100vw - 1.2rem));
}

h2,
p {
  margin: 0 0 calc(var(--f1-step) * 2.5);
}

.window > article {
  margin-bottom: calc(var(--f1-step) * 2);
}

.window footer {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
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
    inset: 3.4rem 0.6rem auto auto;
  }
}
</style>
