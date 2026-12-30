import { ref, watch } from "vue";

export type PageKey = "dashboard" | "explorer" | "admin";
export const pages = [
  { key: "dashboard", name: "Dashboards", icon: "dashboard" },
  { key: "flows", name: "Flows", icon: "flow" },
  { key: "history", name: "History", icon: "chart" },
  { key: "notifications", name: "Notifications", icon: "bell" },
  { key: "admin", name: "Admin", icon: "shield" },
  { key: "explorer", name: "Explorer", icon: "search" },
] as const;
const built = ["dashboard", "explorer", "admin"];
const read = () => (built.includes(location.hash.slice(1)) ? location.hash.slice(1) : "dashboard") as PageKey;

/** The page that is open. Only three are in the prototype. */
export const page = ref<PageKey>(read());
export const isBuilt = (key: string) => built.includes(key);
export const open = (key: string) => void (isBuilt(key) && (location.hash = key));
addEventListener("hashchange", () => (page.value = read()));
/* The selected object is far down in the list. */
const showSelected = () => page.value === "explorer" && setTimeout(() => [...document.querySelectorAll<HTMLElement>("li button, .v-list-item, button")].find((each) => each.textContent?.trim().startsWith("Reading lamp"))?.scrollIntoView({ block: "center" }), 300);
watch(page, showSelected, { immediate: true });
watch(page, (key) => parent.postMessage({ page: `#${key}` }, location.origin));

export const theme = ref(new URLSearchParams(location.search).get("theme") ?? "night");
addEventListener("message", ({ data, origin }) => origin === location.origin && data?.theme && (theme.value = data.theme));
watch(theme, (key) => (document.documentElement.dataset.theme = key));
