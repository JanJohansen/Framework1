import { createApp } from "vue";
import { theme } from "./view";

/* PROTOTYPE. Four versions of the same three pages, which `Bar.vue` chooses between. */
const versions: Record<string, () => Promise<{ default(): ReturnType<typeof createApp> }>> = {
  own: () => import("./own/start"),
  reka: () => import("./reka/start"),
  nuxt: () => import("./nuxt/start"),
  vuetify: () => import("./vuetify/start"),
};
const wanted = new URLSearchParams(location.search).get("version") ?? "reka";
document.documentElement.dataset.theme = theme.value;
(await versions[wanted]!()).default().mount("#app");
