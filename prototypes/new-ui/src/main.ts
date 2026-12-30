import { createApp } from "vue";
import { theme } from "./view";

/* PROTOTYPE. Five versions of the same three pages, which `Bar.vue` chooses between. */
const versions: Record<string, () => Promise<{ default(): ReturnType<typeof createApp> }>> = {
  chosen: () => import("./chosen/start"),
  own: () => import("./own/start"),
  reka: () => import("./reka/start"),
  nuxt: () => import("./nuxt/start"),
  vuetify: () => import("./vuetify/start"),
};
const wanted = new URLSearchParams(location.search).get("version") ?? "chosen";
document.documentElement.dataset.theme = theme.value;
(await versions[wanted]!()).default().mount("#app");
