import { defineApp, usualThemes } from "@f1/server";

/** Agents 1, in which AI agents work together in teams, and are seen and controlled. It runs beside Home 1, with a port and data of its own. */
export default defineApp({
  name: "orchestrator",
  title: "Agents 1",
  shortTitle: "A1",
  iconFolder: `${import.meta.dir}/../icons`,
  themes: [{ key: "agents", title: "Agents 1", file: `${import.meta.dir}/../themes/agents.css` }, ...usualThemes],
  groupBy: "project",
  port: 4300,
  dataFolder: `${import.meta.dir}/../data`,
  folder: `${import.meta.dir}/..`,
  pluginFolders: [`${import.meta.dir}/../plugins`, `${import.meta.dir}/../../../plugins`],
  approvedPlugins: ["orchestrator", "simple-harness", "pi", "admin", "history", "notifications", "audio", "speech", "explorer"],
  administratorCodeCommand: "bun run administrator-code apps/orchestrator/src/app.ts",
  access: {
    rules: {
      // The page that guests have.
      guest: { objectRules: [{ object: "plugin/notifications", level: "use" }] },
      // A plugin, such as one that runs flows, can send something to an agent.
      plugin: { typeRules: [{ type: "orchestrator.member", level: "change" }] },
    },
  },
  required: { admin: "to approve new browsers", orchestrator: "since the app is made of it" },
});
