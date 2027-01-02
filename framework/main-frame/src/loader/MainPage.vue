<script setup lang="ts">
/**
 * What the page loader shows to a browser that is approved: the main frame of the app, or else that of F1. It gives it all that `usePage` has, and the plugins what they need of the page, so that they
 * work the same in any main frame. One that fails before it is seen is replaced by that of F1, and one that fails later says so above it.
 */
import { computed, provide, ref } from "vue";
import { PluginPart, provideCanOpenView, provideFills, provideOffers, provideOpenView, providePage, provideTemplateInside, provideViewPath, useAccess, useF1, type PluginPartName } from "@f1/sdk/vue";
import MainFrame from "../frame/MainFrame.vue";
import { addressOf } from "./address.ts";
import { appOfPage } from "./app-of-page.ts";
import { appPlace, appUi } from "./app-ui.ts";
import DiskFullHeader from "./DiskFullHeader.vue";
import { loadedUisKey, usePluginUis, type LoadedUi } from "./plugin-uis.ts";
import PluginPartInPlace from "./PluginPart.vue";
import PluginPlace from "./PluginPlace.vue";
import { theme, themes } from "./themes.ts";
import { useAddress } from "./use-address.ts";
import { useNotifications } from "./use-notifications.ts";
import { useReloading } from "./use-reloading.ts";
import { useValueTypes } from "./value-types.ts";

const f1 = useF1();
const { uis, isLoaded, isInstalled } = usePluginUis(f1);
const access = useAccess(f1);
useValueTypes(f1, () => uis.value.flatMap(({ valueRenderers }) => valueRenderers));
const { address, open, replace } = useAddress();
const { needsReload, reload } = useReloading();

/** What was wrong with the main frame of the app, if it could not be shown. */
const frameProblem = ref<string>();
let isDrawn = false;
function onFrameProblem(problem: string) {
  if (!isDrawn) frameProblem.value = `Its main frame could not be shown. ${problem}`;
}

const plugins = computed(() => 
  uis.value.map(({ name, title, ui, problem, isOutdated, objects }) => {
    const mayOpen = objects.some((object) => access.allows(object, "use"));
    return { name, title, parts: partsOf({ ui, problem }, mayOpen), isAtBottom: ui?.isAtBottom === true, mayOpen, problem, isOutdated };
  }),
);
/** The status and the tool are there for every role, since they can be what makes this browser a speaker or a camera. */
function partsOf({ ui, problem }: Pick<LoadedUi, "ui" | "problem">, mayOpen: boolean): PluginPartName[] {
  if (problem !== undefined) return mayOpen ? ["navigation", "view"] : [];
  return [...(ui?.view && mayOpen ? (["navigation", "view"] as const) : []), ...(ui?.status ? (["status"] as const) : []), ...(ui?.tool ? (["tool"] as const) : [])];
}

providePage({
  get plugins() {
    return plugins.value;
  },
  get isLoaded() {
    return isLoaded.value && access.isKnown;
  },
  isInstalled,
  get address() {
    return address.value;
  },
  open,
  replace,
  addressOf,
  notifications: useNotifications(),
  themes,
  get theme() {
    return theme.value;
  },
  set theme(chosen) {
    theme.value = chosen;
  },
  get needsReload() {
    return needsReload.value;
  },
  reload,
  get problem() {
    return appUi.problem ?? frameProblem.value;
  },
});
provide(loadedUisKey, uis);
provideTemplateInside(PluginPart, PluginPartInPlace);
provideViewPath((path, { replaces = false } = {}) => address.value && (replaces ? replace : open)(address.value.plugin, path));
provideOpenView((plugin, path) => open(plugin, path));
provideCanOpenView((plugin) => plugins.value.some(({ name, parts }) => name === plugin && parts.includes("view")));
provideFills(() => uis.value.flatMap(({ fills }) => fills));
provideOffers(() => uis.value.flatMap(({ offers }) => offers));
</script>

<template>
  <div class="page">
    <DiskFullHeader />
    <!-- It scrolls when the main frame of an app is higher than the window. -->
    <div class="main-frame">
      <PluginPlace v-if="appUi.ui.mainFrame && frameProblem === undefined" key="app" :plugin="appPlace" :title="`The main frame of ${appOfPage.title}`" @drawn="isDrawn = true" @problem="onFrameProblem">
        <component :is="appUi.ui.mainFrame" />
      </PluginPlace>
      <PluginPlace v-else key="f1" :plugin="appPlace" title="The main frame">
        <MainFrame :logo="appUi.ui.logo" />
      </PluginPlace>
    </div>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  height: 100dvh;
}

.main-frame {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
</style>
