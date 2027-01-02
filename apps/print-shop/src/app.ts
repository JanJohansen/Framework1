import { defineApp, usualThemes } from "@f1/server";

/**
 * A made-up app for a shop with printers. Nobody uses it. The tests run it, to show that F1 works for something that has nothing to do with homes, and it is an example of all that an app can have
 * of its own. `bun run print-shop` starts it beside Home 1.
 */
export default defineApp({
  name: "print-shop",
  title: "The Print Shop",
  shortTitle: "Print",
  iconFolder: `${import.meta.dir}/../icons`,
  themes: [
    { key: "print-shop", title: "The print shop", file: `${import.meta.dir}/../themes/print-shop.css` },
    // An example of a theme that changes the shapes, and not only the colours.
    { key: "workshop", title: "Workshop", file: `${import.meta.dir}/../themes/workshop.css` },
    ...usualThemes,
  ],
  uiFile: `${import.meta.dir}/../ui/src/index.ts`,
  groupBy: "department",
  port: 4200,
  dataFolder: `${import.meta.dir}/../data`,
  folder: `${import.meta.dir}/..`,
  pluginFolders: [`${import.meta.dir}/../plugins`, `${import.meta.dir}/../../../plugins`],
  approvedPlugins: ["printers", "admin", "dashboard", "flow", "history", "notifications", "explorer"],
  pluginTemplate: "plugin-template",
  administratorCodeCommand: "bun run administrator-code apps/print-shop/src/app.ts",
  required: { admin: "to approve new computers" },
  access: {
    rules: {
      // The pages that guests have.
      guest: { objectRules: [{ object: "plugin/dashboard", level: "use" }, { object: "plugin/notifications", level: "use" }] },
      // It has the settings of a plugin, which a developer may only read, and also the calls that make flows.
      developer: { objectRules: [{ object: "flow/engine", level: "change" }] },
    },
  },
});
