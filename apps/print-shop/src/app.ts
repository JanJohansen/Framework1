import { defineApp } from "@f1/server";

/**
 * A made-up app for a shop with printers. Nobody uses it. The tests run it, to show that F1 works for something that has nothing to do with homes, and it is an example of all that an app can have
 * of its own. `bun run print-shop` starts it beside Home 1.
 */
export default defineApp({
  name: "print-shop",
  title: "The Print Shop",
  shortTitle: "Print",
  iconFolder: `${import.meta.dir}/../icons`,
  lookFile: `${import.meta.dir}/../look.css`,
  uiFile: pathOf("@print-shop/ui"),
  groupBy: "department",
  port: 4200,
  dataFolder: `${import.meta.dir}/../data`,
  plugins: [
    { name: "printers", title: "Printers", serverFile: pathOf("@print-shop/printers/plugin-server") },
    { name: "admin", title: "Admin", uiFile: pathOf("@f1/admin/ui") },
    { name: "dashboard", title: "Dashboards", serverFile: pathOf("@f1/dashboard/plugin-server"), uiFile: pathOf("@f1/dashboard/ui") },
    { name: "flow", title: "Flows", serverFile: pathOf("@f1/flow/plugin-server"), uiFile: pathOf("@f1/flow/ui") },
    { name: "history", title: "History", serverFile: pathOf("@f1/history/plugin-server"), uiFile: pathOf("@f1/history/ui") },
    { name: "notifications", title: "Notifications", uiFile: pathOf("@f1/notifications/ui") },
    { name: "explorer", title: "Explorer", uiFile: pathOf("@f1/explorer/ui") },
  ],
  required: { admin: "to approve new computers" },
});

function pathOf(entryPoint: string): string {
  return Bun.fileURLToPath(import.meta.resolve(entryPoint));
}
