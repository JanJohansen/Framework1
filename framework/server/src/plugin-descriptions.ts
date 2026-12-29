import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, extname, resolve, sep } from "node:path";
import type { FoundPlugin } from "@f1/core";
import type { App, PluginPackage } from "./app.ts";

/** What F1 offers plugins, which `f1` in the file of a plugin must be. It becomes another number only when plugins that were made earlier stop working. */
export const pluginInterface = 1;

export const descriptionFile = "f1-plugin.json";
/** How large an icon can be, in bytes, since everybody who looks at the plugins gets it. */
const largestIcon = 50_000;
const iconTypes: Readonly<Record<string, string>> = { ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };

/** What the file of a plugin says, with `f1-plugin.json` in its folder. See docs/plugin-guide.md. */
interface PluginDescriptionFile {
  readonly name: string;
  readonly title: string;
  readonly description?: string;
  readonly version: string;
  readonly icon?: string;
  readonly f1: number;
  readonly apps?: readonly string[];
  readonly server?: string;
  readonly ui?: string;
  readonly instances?: "one" | "several";
}

/** One that was found, with all that is needed to run it, unless there is a problem. */
export interface PluginInFolder extends FoundPlugin {
  /** Missing when it cannot be used, and `problem` then says why. */
  readonly plugin?: PluginPackage;
}

export interface WhereToLook {
  /** What the app saves, where `plugins` has those that somebody has added. */
  readonly dataFolder?: string;
  /** Whether the plugin template is one of them. */
  readonly withTemplate?: boolean;
}

/**
 * Finds the plugins of an app: those that come with it first, and then those in the data folder. Only the descriptions are read, so none of their code runs. One with a mistake is there too, and says
 * what is wrong.
 */
export function findPlugins(app: App, { dataFolder, withTemplate = false }: WhereToLook = {}): PluginInFolder[] {
  const found: PluginInFolder[] = [];
  const folderByName = new Map<string, string>();
  for (const parent of [...(app.pluginFolders ?? []), ...(dataFolder === undefined ? [] : [`${dataFolder}/plugins`])]) {
    if (!existsSync(parent)) continue;
    for (const entry of readdirSync(parent, { withFileTypes: true })) {
      const folder = resolve(parent, entry.name);
      if (!existsSync(`${folder}/${descriptionFile}`)) continue;
      const each = readPlugin(folder, app);
      if (each.name === app.pluginTemplate && !withTemplate) continue;
      const other = folderByName.get(each.name);
      if (other === undefined) folderByName.set(each.name, folder);
      found.push(other === undefined ? each : { ...withoutPlugin(each), problem: `There is another plugin called "${each.name}", in ${other}, and that one is used` });
    }
  }
  return found;
}

const withoutPlugin = ({ plugin: _, ...rest }: PluginInFolder): FoundPlugin => rest;

/** Reads the description in a folder. What can be read is shown also when something else in it is wrong. */
function readPlugin(folder: string, app: App): PluginInFolder {
  const name = basename(folder);
  let given: Partial<Record<keyof PluginDescriptionFile, unknown>> = {};
  try {
    const content: unknown = JSON.parse(readFileSync(`${folder}/${descriptionFile}`, "utf8"));
    if (typeof content !== "object" || content === null || Array.isArray(content)) throw new Error("It has no fields");
    given = content;
  } catch (error) {
    return { name, title: name, folder, problem: `${descriptionFile} cannot be read. ${error instanceof Error ? error.message : error}` };
  }
  const text = (field: keyof PluginDescriptionFile) => (typeof given[field] === "string" && given[field] !== "" ? (given[field] as string) : undefined);
  const [description, version, icon] = [text("description"), text("version"), iconIn(folder, given.icon)];
  const about = { name, title: text("title") ?? name, folder, ...(description !== undefined && { description }), ...(version !== undefined && { version }), ...(icon.data !== undefined && { icon: icon.data }) };
  const problem = problemIn(given, folder, app) ?? icon.problem;
  if (problem !== undefined) return { ...about, problem };
  const { server, ui, instances } = given as unknown as PluginDescriptionFile;
  const { folder: _, ...package_ } = about;
  return {
    ...about,
    // One of the repo has its SDKs as a package has them.
    plugin: { ...package_, ...(app.folder !== undefined && !existsSync(`${folder}/node_modules`) && { sdksFrom: app.folder }), ...(server !== undefined && { serverFile: resolve(folder, server) }), ...(ui !== undefined && { uiFile: resolve(folder, ui) }), ...(instances === "several" && { canHaveSeveral: true }) },
  };
}

/** The first thing that is wrong with a description, for a person. */
function problemIn(given: Partial<Record<keyof PluginDescriptionFile, unknown>>, folder: string, app: App): string | undefined {
  const { name, title, description, version, f1, apps, server, ui, instances } = given;
  const wrong = (field: keyof PluginDescriptionFile, wanted: string) => `"${field}" in ${descriptionFile} must be ${wanted}`;
  if (typeof name !== "string" || !/^[a-z][a-z0-9-]*$/.test(name)) return wrong("name", "small letters, digits and -, and begin with a letter");
  if (name !== basename(folder)) return wrong("name", `the same as the name of the folder, "${basename(folder)}"`);
  if (reserved.includes(name)) return `No plugin can be called "${name}"`;
  if (typeof title !== "string" || title === "") return wrong("title", "a text");
  if (description !== undefined && typeof description !== "string") return wrong("description", "a text");
  if (typeof version !== "string" || version === "") return wrong("version", 'a text, such as "1.0.0"');
  if (typeof f1 !== "number") return wrong("f1", `the version of what F1 offers plugins, which is ${pluginInterface}`);
  if (f1 !== pluginInterface) return `It needs version ${f1} of what F1 offers plugins, and this F1 has version ${pluginInterface}`;
  if (apps !== undefined && !(Array.isArray(apps) && apps.every((each) => typeof each === "string"))) return wrong("apps", "a list with the names of apps");
  if (apps !== undefined && !(apps as string[]).includes(app.name)) return `It is made for ${(apps as string[]).map((each) => `"${each}"`).join(" and ")}, and this app is "${app.name}"`;
  if (instances !== undefined && instances !== "one" && instances !== "several") return wrong("instances", '"one" or "several"');
  if (server === undefined && ui === undefined) return `${descriptionFile} must have "server", "ui" or both`;
  if (server !== undefined && !isFileIn(folder, server)) return wrong("server", "the path of a file in the folder of the plugin");
  if (ui !== undefined && !isFileIn(folder, ui)) return wrong("ui", "the path of a file in the folder of the plugin");
  return undefined;
}

/** What F1 itself and the page use. */
const reserved = ["f1", "f1-app", "plugin", "client", "type"];

const isFileIn = (folder: string, path: unknown): path is string => typeof path === "string" && resolve(folder, path).startsWith(folder + sep) && existsSync(resolve(folder, path));

/** The icon as an address that has the picture in it, so that it needs no file on the page. */
function iconIn(folder: string, icon: unknown): { data?: string; problem?: string } {
  if (icon === undefined) return {};
  const type = typeof icon === "string" ? iconTypes[extname(icon).toLowerCase()] : undefined;
  if (type === undefined || !isFileIn(folder, icon)) return { problem: `"icon" in ${descriptionFile} must be the path of an SVG, PNG or WebP file in the folder of the plugin` };
  const content = readFileSync(resolve(folder, icon as string));
  if (content.length > largestIcon) return { problem: `The icon is ${Math.ceil(content.length / 1000)} kB, and can be ${largestIcon / 1000} kB` };
  return { data: `data:${type};base64,${content.toString("base64")}` };
}
