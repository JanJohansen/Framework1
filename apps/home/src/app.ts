import { defineApp } from "@f1/server";

/** The app that runs in the home of the owner. This file is the only place that knows which plugins there are. */
export default defineApp({
  name: "home",
  title: "Home 1",
  shortTitle: "H1",
  iconFolder: `${import.meta.dir}/../icons`,
  groupBy: "room",
  plugins: [
    { name: "home-assistant", title: "Home Assistant", serverFile: pathOf("@home/home-assistant/plugin-server") },
    { name: "teamspeak", title: "TeamSpeak", serverFile: pathOf("@home/teamspeak/plugin-server") },
    { name: "admin", title: "Admin", uiFile: pathOf("@f1/admin/ui") },
    { name: "dashboard", title: "Dashboards", serverFile: pathOf("@f1/dashboard/plugin-server"), uiFile: pathOf("@f1/dashboard/ui") },
    { name: "flow", title: "Flows", serverFile: pathOf("@f1/flow/plugin-server"), uiFile: pathOf("@f1/flow/ui") },
    { name: "history", title: "History", serverFile: pathOf("@f1/history/plugin-server"), uiFile: pathOf("@f1/history/ui") },
    { name: "notifications", title: "Notifications", uiFile: pathOf("@f1/notifications/ui") },
    { name: "agents", title: "Agents", serverFile: pathOf("@home/agents/plugin-server"), uiFile: pathOf("@home/agents/ui") },
    { name: "explorer", title: "Explorer", uiFile: pathOf("@f1/explorer/ui") },
  ],
  required: { admin: "to approve new devices" },
  // The name of the image is from before F1 had apps. A home would stop getting new versions if it was changed.
  versions: { image: "janjohansen/framework1", repo: "JanJohansen/Framework1" },
  pluginTemplate: { name: "plugin-template", title: "Plugin template", serverFile: pathOf("@f1/plugin-template/plugin-server"), uiFile: pathOf("@f1/plugin-template/ui") },
});

function pathOf(entryPoint: string): string {
  return Bun.fileURLToPath(import.meta.resolve(entryPoint));
}
