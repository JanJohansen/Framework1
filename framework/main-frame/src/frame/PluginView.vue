<script setup lang="ts">
/**
 * What the main frame provides around the slots of `f1.view@1`: the content with a panel on each side. The title, the toolbar, the buttons for the
 * panels and what the view shows in the footer are parts of the frame, and are moved there.
 */
import { inject, nextTick, onScopeDispose, useTemplateRef, watchEffect } from "vue";
import { isFilled, TemplateSlot, useTemplateUser } from "@f1/sdk/vue";
import PanelButton from "./PanelButton.vue";
import PanelEdge from "./PanelEdge.vue";
import { isNarrow, keepOneOnNarrow, usePanel, type Side } from "./panels.ts";
import { frameKey } from "./places.ts";

// Vue would otherwise take a property that is left out for `false`.
const { title, fullScreen, leftOpen = undefined, rightOpen = undefined } = defineProps<{
  title: string;
  leftTitle?: string;
  rightTitle?: string;
  edgeToEdge?: boolean;
  fullScreen?: boolean;
  leftOpen?: boolean;
  rightOpen?: boolean;
}>();
const emit = defineEmits<{ "update:leftOpen": [open: boolean]; "update:rightOpen": [open: boolean] }>();
const { viewTitles, isFullScreen, placeBeforeTitle, placeAfterTitle, placeInFooter } = inject(frameKey)!;
const plugin = useTemplateUser();
watchEffect(() => viewTitles.set(plugin, title));
watchEffect(() => (isFullScreen.value = fullScreen));
onScopeDispose(() => (isFullScreen.value = false));

const { isOpen: isLeftOpen, size: leftSize } = usePanel({ plugin, side: "left", given: () => leftOpen, tell: (open) => emit("update:leftOpen", open) });
const { isOpen: isRightOpen, size: rightSize } = usePanel({ plugin, side: "right", given: () => rightOpen, tell: (open) => emit("update:rightOpen", open) });
keepOneOnNarrow({ isOpen: isLeftOpen, size: leftSize }, { isOpen: isRightOpen, size: rightSize });

const buttons = { left: useTemplateRef("left-button"), right: useTemplateRef("right-button") };

/** What the user has just used disappears with the panel, so the keyboard continues at the button that opens it again. */
async function collapse(side: Side) {
  (side === "left" ? isLeftOpen : isRightOpen).value = false;
  await nextTick();
  (buttons[side].value?.$el as HTMLElement | undefined)?.focus();
}
</script>

<template>
  <Teleport v-if="placeBeforeTitle" :to="placeBeforeTitle">
    <PanelButton v-if="isFilled($slots.left)" ref="left-button" v-model="isLeftOpen" side="left" />
  </Teleport>
  <Teleport v-if="placeAfterTitle" :to="placeAfterTitle">
    <TemplateSlot v-if="$slots.toolbar" as="div" class="toolbar" :data-plugin="plugin" :content="$slots.toolbar" />
    <PanelButton v-if="isFilled($slots.right)" ref="right-button" v-model="isRightOpen" side="right" />
  </Teleport>
  <Teleport v-if="placeInFooter" :to="placeInFooter">
    <TemplateSlot v-if="$slots.footer" as="span" :data-plugin="plugin" :content="$slots.footer" />
  </Teleport>
  <div class="view" data-frame>
    <template v-if="!fullScreen && isLeftOpen && isFilled($slots.left)">
      <aside class="panel left" :aria-label="leftTitle ?? 'Left panel'" :style="{ width: `${leftSize}px` }">
        <header v-if="leftTitle || isNarrow">
          <span>{{ leftTitle }}</span>
          <PanelButton v-if="isNarrow" :model-value="true" side="left" @update:model-value="collapse('left')" />
        </header>
        <TemplateSlot as="div" class="inside" :data-plugin="plugin" :content="$slots.left" />
      </aside>
      <PanelEdge v-if="!isNarrow" v-model="leftSize" side="left" @collapse="collapse('left')" />
    </template>
    <TemplateSlot as="div" class="content" :class="{ 'edge-to-edge': edgeToEdge }" :data-plugin="plugin" :content="$slots.default" />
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
  padding: 0.75rem 1rem;
}

.edge-to-edge {
  padding: 0;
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
  font-size: 0.8rem;
  font-weight: 600;
  gap: var(--f1-space);
  justify-content: space-between;
  overflow-wrap: anywhere;
  padding: 0.75rem 0.75rem 0;
}

.inside {
  flex: 1;
  overflow: auto;
  padding: 0.75rem;
}

.toolbar {
  align-items: center;
  display: flex;
  gap: var(--f1-space);
  min-width: 0;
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
    order: 1;
    padding-bottom: 0.4rem;
  }
}
</style>
