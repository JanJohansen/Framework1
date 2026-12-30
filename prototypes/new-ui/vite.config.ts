import ui from "@nuxt/ui/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [vue(), ui({ router: false, colorMode: false, ui: { colors: { primary: "blue", neutral: "zinc" } } })],
  build: { cssTarget: "esnext", chunkSizeWarningLimit: 2000, rolldownOptions: { input: ["index.html", "app.html"] } },
});
