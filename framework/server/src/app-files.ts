import { readFileSync } from "node:fs";
import type { AppDescription } from "@f1/core";
import { usualThemes, type Theme } from "@f1/main-frame/themes";

/** A file that the page can ask for. */
export interface PageFile {
  readonly content: Uint8Array<ArrayBuffer> | string;
  readonly type: string;
}

/**
 * What the page has from the app before it is connected to F1: its names and its icon, also for a phone that installs it. The page is built once for all apps, so
 * this is put in when it is served. `appFilesOf` makes it from what the app says about itself.
 */
export interface AppFiles {
  /** The icons, and the description that a browser reads when it installs the page, by their addresses. */
  readonly files: ReadonlyMap<string, PageFile>;
  /** Puts the names and the icon in the page. */
  complete(page: string): string;
}

const icon = "/icon.svg";
const themesFile = "/themes.css";
/** Those that Android wants, which `tools/make-icons.ts` makes. A device can cut the last ones to a circle. */
const pictures = [
  { src: "/icon-192.png", sizes: "192x192" },
  { src: "/icon-512.png", sizes: "512x512" },
  { src: "/icon-to-cut-192.png", sizes: "192x192", purpose: "maskable" },
  { src: "/icon-to-cut-512.png", sizes: "512x512", purpose: "maskable" },
];

export interface AppOnPage extends Omit<AppDescription, "icon"> {
  /** The folder with `icon.svg`, and the pictures that are made from it. */
  readonly iconFolder?: string;
  /** What people can choose between for their browser. Everyone begins with the first. Without it, the app has `usualThemes`, those of F1. A theme counts everywhere on the page, also in plugins. See docs/design/look.md. */
  readonly themes?: readonly Theme[];
  /** What prints an administrator code for this app, when it is not `bun run administrator-code`. The screen for approval shows it. */
  readonly administratorCodeCommand?: string;
  /** The address on the page of the finished UI of the app. */
  readonly ui?: string;
  /** Why it has a UI that cannot be used, for the user. */
  readonly uiProblem?: string;
}

/** What others are told about the app. */
export function describeApp({ name, title, shortTitle, groupBy, iconFolder }: AppOnPage): AppDescription {
  return { name, title, shortTitle, groupBy, ...(iconFolder !== undefined && { icon }) };
}

/**
 * What a user runs to get an administrator code, from where F1 was started. The log and the page both show it. In a container, `f1` is the name of the service in
 * `docker-compose.yml`.
 */
export function codeCommandOf({ administratorCodeCommand = "bun run administrator-code" }: Pick<AppOnPage, "administratorCodeCommand">, isInContainer = false): string {
  return isInContainer ? `docker compose exec f1 ${administratorCodeCommand}` : administratorCodeCommand;
}

export function appFilesOf({ title, shortTitle, iconFolder, themes = usualThemes, administratorCodeCommand, ui, uiProblem }: AppOnPage): AppFiles {
  const files = new Map<string, PageFile>();
  const styles = themes.map(({ file }) => readFileSync(file, "utf8"));
  const colourIn = (name: string) => [styles[0], readFileSync(usualThemes[0]!.file, "utf8")].map((text) => text?.match(new RegExp(`--f1-${name}: (#\\w+)`))?.[1]).find((colour) => colour !== undefined);
  if (iconFolder !== undefined) for (const address of [icon, ...pictures.map(({ src }) => src)]) files.set(address, { content: readFileSync(`${iconFolder}${address}`), type: Bun.file(address).type });
  const manifest = {
    id: "/",
    name: title,
    short_name: shortTitle,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: colourIn("surface"),
    theme_color: colourIn("frame"),
    ...(iconFolder !== undefined && { icons: [{ src: icon, type: "image/svg+xml", sizes: "any" }, ...pictures.map((picture) => ({ ...picture, type: "image/png" }))] }),
  };
  files.set(themesFile, { content: themes.map(({ key }, index) => onlyWhenChosen(key, styles[index]!)).join("\n"), type: "text/css" });
  files.set("/app.webmanifest", { content: JSON.stringify(manifest), type: "application/manifest+json" });

  const head = [
    `<title>${Bun.escapeHTML(title)}</title>`,
    `<meta name="application-name" content="${Bun.escapeHTML(title)}" />`,
    `<meta name="apple-mobile-web-app-title" content="${Bun.escapeHTML(shortTitle)}" />`,
    `<link rel="manifest" href="/app.webmanifest" />`,
    ...(iconFolder === undefined ? [] : [`<link rel="icon" href="${icon}" type="image/svg+xml" />`, `<link rel="apple-touch-icon" href="/icon-to-cut-192.png" />`]),
    ...(administratorCodeCommand === undefined ? [] : [`<meta name="f1-administrator-code" content="${Bun.escapeHTML(administratorCodeCommand)}" />`]),
    ...(ui === undefined ? [] : [`<meta name="f1-app-ui" content="${Bun.escapeHTML(ui)}" />`]),
    ...(uiProblem === undefined ? [] : [`<meta name="f1-app-ui-problem" content="${Bun.escapeHTML(uiProblem)}" />`]),
  ];
  // After the styles of F1, and before anything is shown, since a browser waits for both.
  const ofThemes = `  <link rel="stylesheet" href="${themesFile}" />\n    <script>${chooseTheme(themes)}</script>\n  `;
  return {
    files,
    // As functions, since a title can have a $.
    complete: (page) => page.replace(/<title>[^<]*<\/title>/, () => head.join("\n    ")).replace(/(<div id="app">)[^]*?(<\/div>)/, (_, begin, end) => `${begin}<p>Connecting to ${Bun.escapeHTML(title)} …</p>${end}`).replace("</head>", () => `${ofThemes}</head>`),
  };
}

/**
 * Lets the styles of a theme count only while it is chosen, which `data-theme` on the root says. They are where those of F1 are, so that what is more precise wins, as if both were one file, and so that
 * what a plugin or the main frame writes itself always wins. They do not reach what a plugin has marked with `data-own-look`. Fonts must be outside.
 * In a scope, `:root` finds only what is inside the root, and `:scope` is the root itself.
 */
function onlyWhenChosen(key: string, styles: string): string {
  if (!/^[a-z0-9-]+$/.test(key)) throw new Error(`The key of a theme has small letters, digits and "-", and not ${key}`);
  const fonts = styles.match(/@font-face\s*\{[^}]*\}/g) ?? [];
  return `${fonts.join("\n")}\n@layer f1 {\n@scope (:root[data-theme="${key}"]) to ([data-own-look]) {\n${styles.replace(/@font-face\s*\{[^}]*\}/g, "").replaceAll(/:root\b/g, ":scope")}\n}\n}\n`;
}

/** The program that chooses what the browser remembers before anything is shown, so that the page does not blink. The page gets the list too, as `f1Themes`. */
function chooseTheme(themes: readonly Theme[]): string {
  const list = JSON.stringify(themes.map(({ key, title }) => ({ key, title }))).replaceAll("<", "\\u003c");
  return `var f1Themes = ${list}; (function () { var chosen; try { chosen = JSON.parse(localStorage.getItem("f1.page.theme")); } catch (error) {} var known = f1Themes.some(function (theme) { return theme.key === chosen; }); document.documentElement.dataset.theme = known ? chosen : f1Themes[0].key; })();`;
}
