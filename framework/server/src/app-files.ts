import { readFileSync } from "node:fs";
import type { AppDescription } from "@f1/core";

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
const look = "/look.css";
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
  /** The path of a CSS file with the look of the app. It counts everywhere on the page, also in plugins, as the look of F1 does. See docs/design/main-frame.md. */
  readonly lookFile?: string;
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

export function appFilesOf({ title, shortTitle, iconFolder, lookFile, administratorCodeCommand, ui, uiProblem }: AppOnPage): AppFiles {
  const files = new Map<string, PageFile>();
  if (iconFolder !== undefined) for (const address of [icon, ...pictures.map(({ src }) => src)]) files.set(address, { content: readFileSync(`${iconFolder}${address}`), type: Bun.file(address).type });
  const manifest = {
    id: "/",
    name: title,
    short_name: shortTitle,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0e1014",
    theme_color: "#14171c",
    ...(iconFolder !== undefined && { icons: [{ src: icon, type: "image/svg+xml", sizes: "any" }, ...pictures.map((picture) => ({ ...picture, type: "image/png" }))] }),
  };
  if (lookFile !== undefined) files.set(look, { content: asLook(readFileSync(lookFile, "utf8")), type: "text/css" });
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
  // After the styles of F1, and before anything is shown, since a browser waits for it.
  const styles = lookFile === undefined ? "" : `  <link rel="stylesheet" href="${look}" />\n  `;
  return {
    files,
    // As functions, since a title can have a $.
    complete: (page) => page.replace(/<title>[^<]*<\/title>/, () => head.join("\n    ")).replace(/(<div id="app">)[^]*?(<\/div>)/, (_, begin, end) => `${begin}<p>Connecting to ${Bun.escapeHTML(title)} …</p>${end}`).replace("</head>", () => `${styles}</head>`),
  };
}

/**
 * Puts the look of an app where that of F1 is, so that what is more precise wins, as if both were one file, and so that what a plugin or the main frame writes itself always
 * wins. Like that of F1, it does not reach what a plugin has marked with `data-own-look`. Fonts must be outside.
 * In a scope, `:root` finds only what is inside the root, and `:scope` is the root itself.
 */
function asLook(styles: string): string {
  const fonts = styles.match(/@font-face\s*\{[^}]*\}/g) ?? [];
  return `${fonts.join("\n")}\n@layer f1 {\n@scope (:root) to ([data-own-look]) {\n${styles.replace(/@font-face\s*\{[^}]*\}/g, "").replaceAll(/:root\b/g, ":scope")}\n}\n}\n`;
}
