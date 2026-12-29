<script setup lang="ts">
/** The main frame: the top bar, the navigation, the view that is open, and the footer. It works also if every plugin fails. */
import { computed, provide, ref, shallowReactive, useTemplateRef, watch, watchEffect, watchPostEffect } from "vue";
import { provideFills, provideOffers, provideOpenView, provideViewPath, useF1 } from "@f1/sdk/vue";
import { appOfPage } from "./app-of-page.ts";
import { appPlace, appUi } from "./app-ui.ts";
import BrowserHider from "./BrowserHider.vue";
import ColourChoice from "./ColourChoice.vue";
import ConnectionStatus from "./ConnectionStatus.vue";
import NavigationEntry from "./NavigationEntry.vue";
import NotificationBell from "./NotificationBell.vue";
import NotificationPopups from "./NotificationPopups.vue";
import { frameKey } from "./places.ts";
import PluginPlace from "./PluginPlace.vue";
import { usePluginUis, type LoadedUi } from "./plugin-uis.ts";
import { useRemembered } from "./remembered.ts";
import ToolButton from "./ToolButton.vue";
import { useAddress } from "./use-address.ts";
import { useNotifications } from "./use-notifications.ts";
import { useReloading } from "./use-reloading.ts";

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const { uis, isLoaded, isInstalled } = usePluginUis(useF1());
const { address, open, replace } = useAddress();
const { needsReload, reload } = useReloading();
const lastPlugin = useRemembered<string>("last-view", "");
const showsNames = useRemembered<boolean>("shows-names", true);
const isFullScreen = ref(false);
const notifications = useNotifications();
const popupCorner = useRemembered<string>("popup-corner", "bottom-right");
const bell = useTemplateRef("bell");
const navigationTitles = shallowReactive(new Map<string, string>());
const viewTitles = shallowReactive(new Map<string, string>());

/** One that could not be loaded has an entry too, which leads to the reason. */
const withView = computed(() => uis.value.filter(({ ui, problem }) => ui?.view || problem !== undefined));
const titleOf = ({ name, title }: LoadedUi) => navigationTitles.get(name) ?? title;
const byTitle = (first: LoadedUi, second: LoadedUi) => compare(titleOf(first), titleOf(second));
const sorted = computed(() => withView.value.toSorted(byTitle));
/** What these plugins show is there whichever view is open. */
const withTool = computed(() => uis.value.filter(({ ui }) => ui?.tool).sort(byTitle));
const withStatus = computed(() => uis.value.filter(({ ui }) => ui?.status).sort(byTitle));
const groups = computed(() => [sorted.value.filter(({ ui }) => !ui?.isAtBottom), sorted.value.filter(({ ui }) => ui?.isAtBottom)]);

const current = computed(() => address.value?.plugin);
const shown = computed(() => withView.value.find(({ name }) => name === current.value));
const shownTitle = computed(() => shown.value && (viewTitles.get(shown.value.name) ?? titleOf(shown.value)));
/** Left out when there is none, since a view that knows nothing about paths would otherwise get a property that it has not asked for. */
const pathProperty = computed(() => (address.value?.path === undefined ? {} : { path: address.value.path }));
const outdated = computed(() => uis.value.filter(({ isOutdated }) => isOutdated).map(({ title }) => title));

const placeBeforeTitle = useTemplateRef("before-title");
const placeAfterTitle = useTemplateRef("after-title");
const placeInFooter = useTemplateRef("in-footer");
provide(frameKey, { current, showsNames, isFullScreen, navigationTitles, viewTitles, placeBeforeTitle, placeAfterTitle, placeInFooter });
provideViewPath((path, { replaces = false } = {}) => current.value !== undefined && (replaces ? replace : open)(current.value, path));
provideOpenView((plugin, path) => open(plugin, path));
provideFills(() => uis.value.flatMap(({ fills }) => fills));
provideOffers(() => uis.value.flatMap(({ offers }) => offers));

// An address that leads to an installed plugin is never changed, also when it cannot be shown right now. The plugin may be enabled again.
// One that leads to a plugin that is gone, such as an old bookmark, is changed to something that exists.
// This comes after the entries have been drawn, since only then is it known what they are called, and which is the first.
watchPostEffect(() => {
  if (address.value && (!isLoaded.value || isInstalled(address.value.plugin))) return;
  const last = withView.value.find(({ name }) => name === lastPlugin.value);
  // The first is not known until all have come.
  const chosen = last ?? (isLoaded.value ? groups.value.flat()[0] : undefined);
  if (chosen) replace(chosen.name);
});
watch(shown, (view) => view && (lastPlugin.value = view.name), { immediate: true });
watchEffect(() => (document.title = shownTitle.value === undefined ? appOfPage.title : `${shownTitle.value} – ${appOfPage.title}`));
</script>

<template>
  <div class="frame" :class="{ compact: !showsNames, full: isFullScreen }">
    <header v-show="!isFullScreen">
      <PluginPlace v-if="appUi.ui.logo" :plugin="appPlace" :title="appOfPage.title">
        <div class="brand"><component :is="appUi.ui.logo" :is-narrow="!showsNames" /></div>
        <template #failed><strong class="brand">{{ appOfPage.shortTitle }}</strong></template>
      </PluginPlace>
      <strong v-else class="brand" :title="appOfPage.title"><img v-if="appOfPage.icon" :src="appOfPage.icon" alt="" /><span>{{ appOfPage.shortTitle }}</span></strong>
      <span ref="before-title" class="of-view" />
      <h1>{{ shownTitle }}</h1>
      <span ref="after-title" class="of-view" />
      <div class="tools">
        <PluginPlace v-for="{ name, title, ui } in withTool" :key="name" :plugin="name" :title="title">
          <component :is="ui!.tool" />
          <template #failed="{ problem }">
            <ToolButton :title="`${title} does not work as it should`"><template #icon>!</template>{{ problem }}</ToolButton>
          </template>
        </PluginPlace>
        <ColourChoice />
        <BrowserHider />
      </div>
    </header>
    <nav v-show="!isFullScreen" aria-label="Views">
      <template v-for="(group, index) in groups" :key="index">
        <span v-if="index > 0" class="space" />
        <PluginPlace v-for="{ name, title, ui, problem } in group" :key="name" :plugin="name" :title="title" :problem="problem">
          <component :is="ui.navigation" v-if="ui?.navigation" />
          <NavigationEntry v-else :title="title" />
          <template #failed>
            <NavigationEntry :title="title"><template #badge>!</template></NavigationEntry>
          </template>
        </PluginPlace>
      </template>
      <button type="button" class="names" :aria-pressed="showsNames" aria-label="Show the names" :title="showsNames ? 'Hide the names' : 'Show the names'" @click="showsNames = !showsNames">
        {{ showsNames ? "«" : "»" }}
      </button>
    </nav>
    <main>
      <p v-if="appUi.problem" class="notice" role="alert">{{ appOfPage.title }} does not look as it should. {{ appUi.problem }}</p>
      <p v-if="needsReload" class="notice" role="status">There is a new version of {{ appOfPage.title }}. Save what you are editing, and then load the page again. <button type="button" @click="reload">Load it again</button></p>
      <p v-else-if="outdated.length > 0" class="notice" role="status">There is a new version of {{ outdated.join(" and ") }}. Reload the page to use it.</p>
      <div v-if="shown" class="shown">
        <PluginPlace :key="shown.name" :plugin="shown.name" :title="shown.title" :problem="shown.problem">
          <component :is="shown.ui.view" v-if="shown.ui?.view" v-bind="pathProperty" />
        </PluginPlace>
      </div>
      <p v-else-if="!isLoaded" class="nothing">Loading …</p>
      <p v-else-if="withView.length === 0" class="nothing">No installed plugin has anything to show.</p>
      <p v-else class="nothing">There is no view called “{{ current }}” right now. Its plugin may be disabled. Choose another one in the navigation.</p>
    </main>
    <footer v-show="!isFullScreen">
      <ConnectionStatus />
      <PluginPlace v-for="{ name, title, ui } in withStatus" :key="name" :plugin="name" :title="title">
        <component :is="ui!.status" />
        <template #failed="{ problem }"><span :title="problem">{{ title }} !</span></template>
      </PluginPlace>
      <span ref="in-footer" class="in-footer" />
      <!-- When the footer is hidden, it is in the corner instead, as long as there are current notifications. -->
      <Teleport to="body" :disabled="!isFullScreen">
        <span v-show="!isFullScreen || notifications.current.value.length > 0" class="bell-place" :class="{ alone: isFullScreen }">
          <NotificationBell ref="bell" v-model:corner="popupCorner" :notifications="notifications" :has-center="isInstalled('notifications')" />
        </span>
      </Teleport>
    </footer>
    <!-- The notification center shows the same in the middle of the page. -->
    <NotificationPopups v-if="!(current === 'notifications' && !address?.path)" :notifications="notifications" :corner="popupCorner" @show-all="bell?.open()" />
  </div>
</template>

<style scoped>
/* The top bar, the navigation and the footer are one area without lines, and the view lies in it. */
.frame {
  background: var(--f1-frame);
  display: grid;
  grid-template:
    "top top" 3rem
    "navigation view" minmax(0, 1fr)
    "footer footer" auto / 5.25rem minmax(0, 1fr);
  height: 100dvh;
}

.compact {
  grid-template-columns: 3.25rem minmax(0, 1fr);
}

header {
  align-items: center;
  display: flex;
  gap: var(--f1-space);
  grid-area: top;
  padding-right: 0.6rem;
}

.brand {
  align-items: center;
  display: flex;
  gap: 0.4rem;
  justify-content: center;
  overflow: hidden;
  white-space: nowrap;
  width: 5.25rem;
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
  font-size: 1.05rem;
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
  gap: 0.35rem;
  grid-area: navigation;
  overflow: hidden auto;
  padding: 0.35rem 0.35rem 0.5rem;
}

.compact nav {
  padding-inline: 0;
}

.space {
  flex: 1;
}

.names {
  background: none;
  border: none;
  border-radius: var(--f1-radius);
  color: var(--f1-quiet);
  cursor: pointer;
  flex: none;
  font: inherit;
  min-height: 1.9rem;
}

.names:hover {
  color: var(--f1-text);
}

main {
  background: var(--f1-surface);
  border-radius: 0.9rem 0 0 0.9rem;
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
  padding: 0.75rem 1rem;
}

.notice {
  background: var(--f1-raised);
  color: var(--f1-warning);
  margin: 0;
  padding: 0.5rem 1rem;
}

footer {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex-wrap: wrap;
  font-size: 0.75rem;
  gap: 0 1.25rem;
  grid-area: footer;
  min-height: 1.6rem;
  padding: 0 0.75rem;
}

.in-footer {
  margin-left: auto;
}

.alone {
  background: var(--f1-frame);
  border-radius: 0.6rem 0 0;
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
    flex-wrap: wrap;
    padding-left: 0.6rem;
  }

  .brand,
  .compact .brand {
    width: auto;
  }

  nav,
  .compact nav {
    flex-direction: row;
    overflow: auto hidden;
    padding: 0 0.35rem;
  }

  .space,
  .names {
    display: none;
  }

  main {
    border-radius: 0.9rem;
  }
}
</style>
