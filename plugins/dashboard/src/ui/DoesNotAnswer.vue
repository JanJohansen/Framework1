<script setup lang="ts">
/** What a card has instead of controls and values while its object is offline, so that nobody takes an old value for the one of now. It says since when, and a click on it opens the object. */
import { momentText } from "@f1/sdk";
import { Icon } from "@f1/sdk/vue";

defineProps<{ name: string; /** When it last told anything. */ lastSeen?: number; canOpen?: boolean }>();
const emit = defineEmits<{ open: [] }>();
</script>

<template>
  <component :is="canOpen ? 'button' : 'div'" :type="canOpen ? 'button' : undefined" class="offline" :title="canOpen ? `Opens ${name}` : undefined" @click="canOpen && emit('open')">
    <span class="triangle"><Icon name="warning" /></span>
    <span class="about">
      <strong class="name">{{ name }}</strong>
      <span class="problem">Does not answer</span>
      <small v-if="lastSeen !== undefined">Last seen {{ momentText(lastSeen, "minutes") }}</small>
    </span>
  </component>
</template>

<style scoped>
/* Over the border of the card too, which belongs to what is around it. */
.offline,
.offline:hover:enabled {
  align-items: center;
  background: color-mix(in oklab, var(--f1-bad) 20%, var(--f1-card));
  border: none;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px var(--f1-bad), 0 0 0 1px var(--f1-bad);
  box-sizing: border-box;
  display: flex;
  gap: calc(var(--f1-step) * 3);
  height: 100%;
  justify-content: flex-start;
  overflow: hidden;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
  text-align: left;
  width: 100%;
}

.triangle {
  color: var(--f1-bad);
  flex: none;
  font-size: calc(var(--f1-text-title) * 1.5);
}

.about {
  line-height: 1.3;
  min-width: 0;
}

.about > * {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.problem {
  color: var(--f1-bad);
  font-weight: 600;
}

@container card (max-height: 4.5rem) {
  .triangle {
    font-size: var(--f1-text-title);
  }

  small {
    display: none;
  }
}

@container card (max-height: 3rem) {
  .offline {
    padding-block: 0;
  }

  .about {
    display: flex;
    gap: calc(var(--f1-step) * 2);
  }
}

@container card (max-width: 8rem) {
  .offline {
    gap: calc(var(--f1-step) * 1.5);
    padding-inline: calc(var(--f1-step) * 1.5);
  }

  .triangle {
    font-size: var(--f1-text-title);
  }
}
</style>
