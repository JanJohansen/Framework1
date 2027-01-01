<script setup lang="ts">
/**
 * What the main frame provides around the slots of `f1.view@1`: the content with a panel on each side. The title, the toolbar, the buttons for the
 * panels and what the view shows in the footer are parts of the frame, and are moved there. Only the buttons for the panels are at the edges of those instead, so that
 * the title and the tabs never move. On a narrow screen, they are in the top bar.
 */
import { inject, nextTick, onScopeDispose, reactive, ref, useTemplateRef, watch, watchEffect } from "vue";
import { isFilled, TemplateSlot, useTemplateUser } from "@f1/sdk/vue";
import PanelButton from "./PanelButton.vue";
import PanelEdge from "./PanelEdge.vue";
import { isNarrow, keepOneOnNarrow, usePanel, type Side } from "./panels.ts";
import { frameKey } from "./places.ts";

// Vue would otherwise take a property that is left out for `false`.
const { title, fullScreen, leftOpen = undefined, rightOpen = undefined, leftShows, rightShows } = defineProps<{
  title: string;
  leftTitle?: string;
  rightTitle?: string;
  edgeToEdge?: boolean;
  fullScreen?: boolean;
  leftOpen?: boolean;
  rightOpen?: boolean;
  leftShows?: string;
  rightShows?: string;
}>();
const emit = defineEmits<{ "update:leftOpen": [open: boolean]; "update:rightOpen": [open: boolean] }>();
const { viewTitles, isFullScreen, placeAfterTitle, placeInFooter } = inject(frameKey)!;
const plugin = useTemplateUser();
watchEffect(() => viewTitles.set(plugin, title));
watchEffect(() => (isFullScreen.value = fullScreen));
onScopeDispose(() => (isFullScreen.value = false));

const { isOpen: isLeftOpen, size: leftSize } = usePanel({ plugin, side: "left", given: () => leftOpen, tell: (open) => emit("update:leftOpen", open) });
const { isOpen: isRightOpen, size: rightSize } = usePanel({ plugin, side: "right", given: () => rightOpen, tell: (open) => emit("update:rightOpen", open) });
keepOneOnNarrow({ isOpen: isLeftOpen, size: leftSize }, { isOpen: isRightOpen, size: rightSize });

/** How often each panel has got something else to show while it was hidden. */
const news = reactive({ left: 0, right: 0 });
watch(() => leftShows, (now) => now !== undefined && !isLeftOpen.value && news.left++);
watch(() => rightShows, (now) => now !== undefined && !isRightOpen.value && news.right++);

const buttons = { left: useTemplateRef("left-button"), right: useTemplateRef("right-button") };

/** In pixels. The button for the right panel is beside the scroll bar of the content, and not on it. The size inside changes when the bar comes or goes. */
const scrollBar = ref(0);
const content = useTemplateRef("content");
watchEffect((onCleanup) => {
  const element = content.value?.$el;
  if (!(element instanceof HTMLElement)) return;
  const observer = new ResizeObserver(() => (scrollBar.value = element.offsetWidth - element.clientWidth));
  observer.observe(element);
  onCleanup(() => observer.disconnect());
});

/** What the user has just used disappears with the panel, so the keyboard continues at the button that opens it again. */
async function collapse(side: Side) {
  (side === "left" ? isLeftOpen : isRightOpen).value = false;
  await nextTick();
  (buttons[side].value?.$el as HTMLElement | undefined)?.focus();
}
</script>

<template>
  <Teleport v-if="placeAfterTitle" :to="placeAfterTitle">
    <!-- On a narrow screen, there is no edge that it can be on. The toolbar is on a line of its own there, so nothing moves. -->
    <PanelButton v-if="isNarrow && isFilled($slots.left)" ref="left-button" :news="news.left" v-model="isLeftOpen" side="left" />
    <TemplateSlot v-if="$slots.toolbar" as="div" class="toolbar" :data-plugin="plugin" :content="$slots.toolbar" />
    <PanelButton v-if="isNarrow && isFilled($slots.right)" ref="right-button" :news="news.right" v-model="isRightOpen" side="right" />
  </Teleport>
  <Teleport v-if="placeInFooter" :to="placeInFooter">
    <TemplateSlot v-if="$slots.footer" as="span" :data-plugin="plugin" :content="$slots.footer" />
  </Teleport>
  <div class="view" data-frame>
    <template v-if="!fullScreen && isLeftOpen && isFilled($slots.left)">
      <aside class="panel left" :aria-label="leftTitle ?? 'Left panel'" :style="{ width: `${leftSize}px` }">
        <!-- Without a title there is no room for a button of its own, since the one in the top bar is always there. -->
        <header v-if="leftTitle">
          <span>{{ leftTitle }}</span>
          <PanelButton v-if="isNarrow" :model-value="true" side="left" @update:model-value="collapse('left')" />
        </header>
        <TemplateSlot as="div" class="inside" :data-plugin="plugin" :content="$slots.left" />
      </aside>
      <PanelEdge v-if="!isNarrow" v-model="leftSize" side="left" @collapse="collapse('left')" />
    </template>
    <div v-if="!isNarrow && !fullScreen && isFilled($slots.left)" class="at-edge"><PanelButton ref="left-button" :news="news.left" v-model="isLeftOpen" side="left" is-at-edge /></div>
    <TemplateSlot ref="content" as="div" class="content" :class="{ 'edge-to-edge': edgeToEdge }" :data-plugin="plugin" :content="$slots.default" />
    <div v-if="!isNarrow && !fullScreen && isFilled($slots.right)" class="at-edge" :style="{ right: `${scrollBar}px` }"><PanelButton ref="right-button" :news="news.right" v-model="isRightOpen" side="right" is-at-edge /></div>
    <template v-if="!fullScreen && isRightOpen && isFilled($slots.right)">
      <PanelEdge v-if="!isNarrow" v-model="rightSize" side="right" @collapse="collapse('right')" />
      <aside class="panel right" :aria-label="rightTitle ?? 'Right panel'" :style="{ width: `${rightSize}px` }">
        <header v-if="rightTitle || isNarrow">
          <span>{{ rightTitle }}</span>
          <PanelButton v-if="isNarrow" :model-value="true" side="right" @update:model-value="collapse('right')" />
        </header>
        <TemplateSlot as="div" class="inside" :data-plugin="plugin" :content="$slots.right" />
      </aside>
    </template>
  </div>
</template>

<style scoped>
.view {
  display: flex;
  height: 100%;
}

.content {
  box-sizing: border-box;
  flex: 1;
  min-width: 0;
  overflow: auto;
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.edge-to-edge {
  padding: 0;
}

/* It takes no room, so that the content is the same with and without it. */
.at-edge {
  align-self: center;
  flex: none;
  position: relative;
  width: 0;
  z-index: 2;
}

.panel {
  background: var(--f1-surface);
  box-sizing: border-box;
  display: flex;
  flex: none;
  flex-direction: column;
  /* The window can have become smaller since the user chose the size. */
  max-width: 50vw;
}

.panel > header {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  font-size: var(--f1-text-small);
  font-weight: 600;
  gap: calc(var(--f1-step) * 2);
  justify-content: space-between;
  overflow-wrap: anywhere;
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 3) 0;
}

.inside {
  flex: 1;
  overflow: auto;
  padding: calc(var(--f1-step) * 3);
}

/* What the view can do is at the right end, and its parts are beside the title. */
.toolbar {
  align-items: center;
  align-self: stretch;
  display: flex;
  flex: 1;
  gap: calc(var(--f1-step) * 2);
  justify-content: flex-end;
  min-width: 0;
}

.toolbar :deep([role="tablist"]) {
  align-self: stretch;
  border: none;
  flex-wrap: nowrap;
  margin: 0 auto 0 calc(var(--f1-step) * 5);
}

@media (max-width: 700px) {
  .panel {
    inset: 0;
    max-width: none;
    position: absolute;
    width: auto !important;
    z-index: 2;
  }

  .toolbar {
    flex-basis: 100%;
    flex-wrap: wrap;
    justify-content: flex-start;
    order: 1;
    padding-bottom: calc(var(--f1-step) * 1.5);
  }

  /* They can be moved sideways when there is no room for all. */
  .toolbar :deep([role="tablist"]) {
    margin: 0;
    overflow-x: auto;
    white-space: nowrap;
  }

  /* Otherwise they are squeezed until the texts lie over each other. */
  .toolbar :deep([role="tab"]) {
    flex: none;
  }
}
</style>
