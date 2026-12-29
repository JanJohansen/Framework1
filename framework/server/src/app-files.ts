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
}

/** What others are told about the app. */
export function describeApp({ name, title, shortTitle, groupBy, iconFolder }: AppOnPage): AppDescription {
  return { name, title, shortTitle, groupBy, ...(iconFolder !== undefined && { icon }) };
}

export function appFilesOf({ title, shortTitle, iconFolder }: AppOnPage): AppFiles {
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
  files.set("/app.webmanifest", { content: JSON.stringify(manifest), type: "application/manifest+json" });

  const head = [
    `<title>${Bun.escapeHTML(title)}</title>`,
    `<meta name="application-name" content="${Bun.escapeHTML(title)}" />`,
    `<meta name="apple-mobile-web-app-title" content="${Bun.escapeHTML(shortTitle)}" />`,
    `<link rel="manifest" href="/app.webmanifest" />`,
    ...(iconFolder === undefined ? [] : [`<link rel="icon" href="${icon}" type="image/svg+xml" />`, `<link rel="apple-touch-icon" href="/icon-to-cut-192.png" />`]),
  ];
  return {
    files,
    // As functions, since a title can have a $.
    complete: (page) => page.replace(/<title>[^<]*<\/title>/, () => head.join("\n    ")).replace(/(<div id="app">)[^]*?(<\/div>)/, (_, begin, end) => `${begin}<p>Connecting to ${Bun.escapeHTML(title)} …</p>${end}`),
  };
}
