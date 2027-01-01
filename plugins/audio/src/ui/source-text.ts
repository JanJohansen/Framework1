import { isUrl, musicStart, soundsStart } from "../types/index.ts";

/** What is said where nothing has been chosen, which is an empty text. */
export const noSource = "Not chosen";

/** What people call a folder that a player plays, such as "Music / Jazz". */
export function folderText(folder: string): string {
  if (folder === "") return "All files";
  const [first = "", ...inside] = folder.split("/").filter(Boolean);
  return [first.charAt(0).toUpperCase() + first.slice(1), ...inside].join(" / ");
}

/** What people call a source: a URL as it is, and a file without its folder Sounds or Music and without its format. */
export function sourceText(source: string): string {
  if (source === "") return noSource;
  if (isUrl(source)) return source;
  return source.slice(source.startsWith(soundsStart) ? soundsStart.length : musicStart.length).replace(/\.[^./]+$/, "");
}
