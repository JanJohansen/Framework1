import { defineApp } from "@f1/server";

/** The app that runs in the home of the owner. This file is the only place that says which plugins it runs from the start. */
export default defineApp({
  name: "home",
  title: "Home 1",
  shortTitle: "H1",
  iconFolder: `${import.meta.dir}/../icons`,
  groupBy: "room",
  folder: `${import.meta.dir}/..`,
  pluginFolders: [`${import.meta.dir}/../plugins`, `${import.meta.dir}/../../../plugins`],
  approvedPlugins: ["home-assistant", "teamspeak", "admin", "dashboard", "flow", "history", "notifications", "mcp", "audio", "speech", "video", "explorer"],
  // Until 2026-12-29.
  renamedPlugins: { agents: "mcp" },
  required: { admin: "to approve new devices" },
  // The name of the image is from before F1 had apps. A home would stop getting new versions if it was changed.
  versions: { image: "janjohansen/framework1", repo: "JanJohansen/Framework1" },
  pluginTemplate: "plugin-template",
});
