import { addCollection } from "@iconify/vue";
import ui from "@nuxt/ui/vue-plugin";
import { createApp } from "vue";
import { icons } from "../icons";
import App from "./App.vue";
import "./style.css";
const asBodies = (from: Record<string, string>) => Object.fromEntries(Object.entries(from).map(([name, lines]) => [name, { body: `<g fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${lines}</g>` }]));
export default () => {
  document.documentElement.classList.add("dark");
  addCollection({ prefix: "f1", icons: asBodies(icons), width: 24, height: 24 });
  // Those that the library uses itself, which would otherwise be fetched from the internet.
  addCollection({ prefix: "lucide", icons: asBodies({ "chevron-down": icons.down!, check: icons.check!, x: icons.close!, menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', search: icons.search! }), width: 24, height: 24 });
  return createApp(App).use(ui);
};
