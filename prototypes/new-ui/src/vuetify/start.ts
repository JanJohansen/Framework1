import { createApp, watch } from "vue";
import { createVuetify } from "vuetify";
import * as components from "./components";
import { aliases, mdi } from "vuetify/iconsets/mdi-svg";
import "vuetify/styles";
import { theme } from "../view";
import App from "./App.vue";
import "./style.css";
const variables = { "border-color": "#ffffff", "border-opacity": 0.1 };
export default () => {
  const vuetify = createVuetify({
    components,
    icons: { defaultSet: "mdi", aliases, sets: { mdi } },
    defaults: { VSwitch: { color: "primary", hideDetails: true, density: "compact", inset: true }, VSlider: { color: "primary", hideDetails: true, density: "compact" }, VSelect: { variant: "outlined", density: "compact", hideDetails: true }, VTextField: { variant: "outlined", density: "compact", hideDetails: true } },
    theme: {
      defaultTheme: theme.value,
      themes: {
        night: { dark: true, colors: { "surface-bright": "#ffffff", background: "#0e1015", surface: "#191d26", primary: "#7aa5ff", success: "#5fd0a5", error: "#ff8a80" }, variables },
        ember: { dark: true, colors: { "surface-bright": "#ffffff", background: "#15110f", surface: "#241d19", primary: "#ff9f5a", success: "#a9cf72", error: "#ff8f86" }, variables },
      },
    },
  });
  watch(theme, (key) => vuetify.theme.change(key));
  return createApp(App).use(vuetify);
};
