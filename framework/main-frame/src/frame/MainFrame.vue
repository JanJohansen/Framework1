<script setup lang="ts">
/** The main frame of F1: the top bar, the navigation, the view that is open, and the footer. It works also if every plugin fails. An app can have another one, so this one also knows only what `usePage` gives. */
import { computed, provide, ref, shallowReactive, useTemplateRef, watch, watchEffect, watchPostEffect, type Component } from "vue";
import { appFrom } from "@f1/sdk";
import { Icon, LevelSign, NavigationTemplate, PluginPart, ProgressText, provideTemplateInside, StatusTemplate, ToolTemplate, useF1, usePage, ViewTemplate, type PluginOnPage, type PluginPartName } from "@f1/sdk/vue";
import { useRemembered } from "../remembered.ts";
import AppLogo from "./AppLogo.vue";
import BrowserHider from "./BrowserHider.vue";
import ThemeChoice from "./ThemeChoice.vue";
import ConnectionStatus from "./ConnectionStatus.vue";
import NavigationEntry from "./NavigationEntry.vue";
import NotificationBell from "./NotificationBell.vue";
import NotificationPopups from "./NotificationPopups.vue";
import { isNarrow } from "./panels.ts";
import { frameKey } from "./places.ts";
import PluginView from "./PluginView.vue";
import StatusEntry from "./StatusEntry.vue";
import ToolButton from "./ToolButton.vue";
import ToolEntry from "./ToolEntry.vue";

const { logo } = defineProps<{ /** What the app has in the corner instead of its icon and short title. */ logo?: Component }>();
const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const page = usePage();
const app = appFrom(useF1());
const { notifications } = page;
const lastPlugin = useRemembered<string>("last-view", "");
const showsNames = useRemembered<boolean>("shows-names", true);
const isFullScreen = ref(false);
const popupCorner = useRemembered<string>("popup-corner", "bottom-right");
const bell = useTemplateRef("bell");
const navigationTitles = shallowReactive(new Map<string, string>());
const viewTitles = shallowReactive(new Map<string, string>());

const titleOf = ({ name, title }: PluginOnPage) => navigationTitles.get(name) ?? title;
const having = (part: PluginPartName) => page.plugins.filter(({ parts }) => parts.includes(part)).sort((first, second) => compare(titleOf(first), titleOf(second)));
const sorted = computed(() => having("view"));
/** What these plugins show is there whichever view is open. */
const withTool = computed(() => having("tool"));
const withStatus = computed(() => having("status"));
const groups = computed(() => [sorted.value.filter(({ isAtBottom }) => !isAtBottom), sorted.value.filter(({ isAtBottom }) => isAtBottom)]);

const current = computed(() => page.address?.plugin);
const shown = computed(() => sorted.value.find(({ name }) => name === current.value));
/** One that is there, but not for this user. */
const refused = computed(() => page.plugins.find(({ name, isForAdministrators }) => name === current.value && isForAdministrators && !shown.value));
const shownTitle = computed(() => shown.value && (viewTitles.get(shown.value.name) ?? titleOf(shown.value)));
const outdated = computed(() => page.plugins.filter(({ isOutdated }) => isOutdated).map(({ title }) => title));

const placeAfterTitle = useTemplateRef("after-title");
const placeInFooter = useTemplateRef("in-footer");
const placeForBell = useTemplateRef("for-bell");
/** Where the bell is instead of in the footer: in the corner when only the view is seen, and in the top bar on a phone, where the footer is mostly hidden. */
const bellIsAt = computed(() => (isFullScreen.value ? "body" : isNarrow.value ? placeForBell.value : null));
provide(frameKey, { current, showsNames, isFullScreen, navigationTitles, viewTitles, placeAfterTitle, placeInFooter });
provideTemplateInside(NavigationTemplate, NavigationEntry);
provideTemplateInside(ViewTemplate, PluginView);
provideTemplateInside(StatusTemplate, StatusEntry);
provideTemplateInside(ToolTemplate, ToolEntry);

// An address that leads to an installed plugin is never changed, also when it cannot be shown right now. The plugin may be enabled again.
// One that leads to a plugin that is gone, such as an old bookmark, is changed to something that exists.
// This comes after the entries have been drawn, since only then is it known what they are called, and which is the first.
watchPostEffect(() => {
  if (page.address && (!page.isLoaded || page.isInstalled(page.address.plugin))) return;
  const last = sorted.value.find(({ name }) => name === lastPlugin.value);
  // The first is not known until all have come.
  const chosen = last ?? (page.isLoaded ? groups.value.flat()[0] : undefined);
  if (chosen) page.replace(chosen.name);
});
watch(shown, (view) => view && (lastPlugin.value = view.name), { immediate: true });
watchEffect(() => (document.title = shownTitle.value === undefined ? app.title : `${shownTitle.value} – ${app.title}`));
</script>

<template>
  <div class="frame" :class="{ compact: !showsNames, full: isFullScreen }">
    <header v-show="!isFullScreen">
      <div v-if="logo" class="brand"><AppLogo :logo="logo" :is-narrow="!showsNames || isNarrow">{{ app.shortTitle }}</AppLogo></div>
      <strong v-else class="brand" :title="app.title"><img v-if="app.icon" :src="app.icon" alt="" /><span>{{ app.shortTitle }}</span></strong>
      <h1>{{ shownTitle }}</h1>
      <span ref="after-title" class="of-view" />
      <div class="tools">
        <PluginPart v-for="{ name, title } in withTool" :key="name" :plugin="name" part="tool">
          <template #failed="{ problem }">
            <ToolButton :title="`${title} does not work as it should`"><template #icon>!</template>{{ problem }}</ToolButton>
          </template>
        </PluginPart>
        <span ref="for-bell" class="for-bell" />
        <ThemeChoice />
        <BrowserHider />
      </div>
    </header>
    <nav v-show="!isFullScreen" aria-label="Views">
      <template v-for="(group, index) in groups" :key="index">
        <span v-if="index > 0" class="space" />
        <PluginPart v-for="{ name } in group" :key="name" :plugin="name" part="navigation" />
      </template>
      <button type="button" class="names" :aria-pressed="showsNames" aria-label="Show the names" :title="showsNames ? 'Hide the names' : 'Show the names'" @click="showsNames = !showsNames">
        <span class="arrow" :class="{ turned: !showsNames }"><Icon name="back" /></span>
      </button>
    </nav>
    <main>
      <p v-if="page.problem" class="notice" role="alert">{{ app.title }} does not look as it should. {{ page.problem }}</p>
      <p v-if="page.needsReload" class="notice" role="status">There is a new version of {{ app.title }}. Save what you are editing, and then reload the page. <button type="button" class="primary" @click="page.reload">Reload</button></p>
      <p v-else-if="outdated.length > 0" class="notice" role="status">There is a new version of {{ outdated.join(" and ") }}. Reload the page to use it.</p>
      <div v-if="shown" class="shown">
        <PluginPart :key="shown.name" :plugin="shown.name" part="view" />
      </div>
      <p v-else-if="!page.isLoaded" class="nothing"><ProgressText text="Loading" /></p>
      <p v-else-if="sorted.length === 0" class="nothing">No installed plugin has anything to show.</p>
      <p v-else-if="refused" class="nothing">{{ refused.title }} is only for administrators. Another administrator can make this browser one, under Admin.</p>
      <p v-else class="nothing">There is no view called “{{ current }}” right now. Its plugin may be disabled. Choose another one in the navigation.</p>
      <!-- The notification center shows the same in the middle of the page. -->
      <NotificationPopups v-if="!(current === 'notifications' && !page.address?.path)" :notifications="notifications" :corner="popupCorner" @show-all="bell?.open()" />
    </main>
    <footer v-show="!isFullScreen">
      <ConnectionStatus />
      <PluginPart v-for="{ name, title } in withStatus" :key="name" :plugin="name" part="status">
        <template #failed="{ problem }"><span class="failed" :title="problem"><LevelSign level="alarm" label="Failed" />{{ title }}</span></template>
      </PluginPart>
      <span ref="in-footer" class="in-footer" />
      <!-- In the corner, it is only there as long as there are current notifications. -->
      <Teleport :to="bellIsAt" :disabled="bellIsAt === null">
        <span v-show="!isFullScreen || notifications.current.length > 0" class="bell-place" :class="{ alone: isFullScreen }">
          <NotificationBell ref="bell" v-model:corner="popupCorner" :notifications="notifications" :has-center="page.isInstalled('notifications')" />
        </span>
      </Teleport>
    </footer>
  </div>
</template>

<style scoped>
/* The top bar, the navigation and the footer are one area without lines, and the view lies in it. */
.frame {
  background: var(--f1-frame);
  display: grid;
  grid-template:
    "top top" 3.25rem
    "navigation view" minmax(0, 1fr)
    "footer footer" auto / 5.5rem minmax(0, 1fr);
  height: 100dvh;
}

.compact {
  grid-template-columns: 3.25rem minmax(0, 1fr);
}

header {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  grid-area: top;
  padding-right: calc(var(--f1-step) * 2.5);
}

.brand {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 1.5);
  justify-content: center;
  overflow: hidden;
  white-space: nowrap;
  width: 5.5rem;
}

.brand img {
  flex: none;
  height: 1.6rem;
  width: 1.6rem;
}

.compact .brand {
  width: 3.25rem;
}

/* The icon is enough where there is no room for both. */
.compact .brand img + span {
  display: none;
}

h1 {
  font-size: var(--f1-text-large);
  /* The title takes only the room it needs, so that the toolbar of a view stays next to it and does not move as it grows. */
  flex: 0 1 auto;
  font-weight: 600;
  margin: 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tools {
  display: flex;
  margin-left: auto;
}

/* What the view puts there lies directly in the top bar. */
.of-view {
  display: contents;
}

nav {
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 1.5);
  grid-area: navigation;
  overflow: hidden auto;
  padding: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 2);
}

.compact nav {
  padding-inline: 0;
}

.space {
  flex: 1;
}

.names,
.names:hover:enabled {
  background: none;
  border-color: transparent;
  color: var(--f1-quiet);
  flex: none;
}

.turned {
  rotate: 180deg;
}

.names:hover:enabled {
  color: var(--f1-text);
}

main {
  background: var(--f1-surface);
  border-radius: var(--f1-card-radius) 0 0 var(--f1-card-radius);
  display: flex;
  flex-direction: column;
  grid-area: view;
  min-width: 0;
  overflow: hidden;
  position: relative;
}

.shown {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.nothing {
  color: var(--f1-quiet);
  margin: 0;
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

/* It waits for the user, or something does not work, and is highlighted like that. */
.notice {
  align-items: center;
  background: color-mix(in oklab, var(--f1-accent) 26%, var(--f1-card));
  border-bottom: 2px solid var(--f1-accent);
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
  margin: 0;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
}

.notice[role="alert"] {
  background: color-mix(in oklab, var(--f1-bad) 24%, var(--f1-card));
  border-color: var(--f1-bad);
  border-radius: 0;
  color: var(--f1-bad);
  font-weight: 600;
}

footer {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--f1-text-small);
  gap: 0 calc(var(--f1-step) * 5);
  grid-area: footer;
  min-height: 2.25rem;
  padding: 0 calc(var(--f1-step) * 3);
}

.failed {
  align-items: center;
  color: var(--f1-bad);
  display: flex;
  gap: var(--f1-step);
}

.in-footer {
  margin-left: auto;
}

.alone {
  background: var(--f1-frame);
  border-radius: var(--f1-card-radius) 0 0;
  bottom: 0;
  position: fixed;
  right: 0;
  z-index: 999;
}

/* Only the view is left. What the frame has is still there, since a view puts things in it. */
.frame.full {
  display: block;
}

.full main {
  border-radius: 0;
  height: 100%;
}

/* The bell is alone in the corner there. */
.full .popups.bottom-right {
  padding-right: calc(var(--f1-step) * 16);
}

@media (max-width: 700px) {
  .frame,
  .compact {
    grid-template:
      "top" auto
      "view" minmax(0, 1fr)
      "footer" auto
      "navigation" auto / minmax(0, 1fr);
  }

  header {
    column-gap: var(--f1-step);
    flex-wrap: wrap;
    padding-left: calc(var(--f1-step) * 2.5);
  }

  .brand,
  .compact .brand {
    width: auto;
  }

  /* The buttons of the frame stay beside the title, which is cut off if it is long. */
  .brand img + span {
    display: none;
  }

  h1 {
    flex: 1 1 3.5rem;
  }

  nav,
  .compact nav {
    flex-direction: row;
    overflow: auto hidden;
    padding: 0 calc(var(--f1-step) * 1.5);
  }

  .space,
  .names {
    display: none;
  }

  main {
    border-radius: var(--f1-card-radius);
  }

  /* There is little room, and it says nothing as long as all is well. */
  .frame > footer:not(:has(.lost, .failed, .problem)) {
    display: none;
  }
}
</style>
