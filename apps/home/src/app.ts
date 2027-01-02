import { agentTypeRules } from "@f1/orchestrator-sdk/access";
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
  access: {
    agents: "mcp.agent@1",
    rules: {
      // The pages that guests have.
      guest: { objectRules: [{ object: "plugin/dashboard", level: "use" }, { object: "plugin/notifications", level: "use" }] },
      developer: {
        typeRules: [{ type: "mcp.agent", level: "read" }, { type: "model-provider", level: "use" }],
        // It has the settings of a plugin, which a developer may only read, and also the calls that make flows.
        objectRules: [{ object: "flow/engine", level: "change" }],
      },
      // For when an administrator has added the plugins for agents: a flow sends something to an agent, and a harness gets a connection to the models.
      plugin: { typeRules: [{ type: "orchestrator.member", level: "change" }, { type: "model-providers.proxy", level: "change" }] },
      // An agent could otherwise give itself more tools.
      agent: { typeRules: [{ type: "mcp.agent", level: "read" }, ...agentTypeRules] },
    },
  },
  // The name of the image is from before F1 had apps. A home would stop getting new versions if it was changed.
  versions: { image: "janjohansen/framework1", repo: "JanJohansen/Framework1" },
  pluginTemplate: "plugin-template",
});
