import type { Client, LiveObject } from "@f1/sdk";
import { soundsStart } from "../types/index.ts";

/** Each uploaded file had an object of this type until 2027-01-01, and a player had a file and an address. */
export const oldFileType = "audio.file@1";

/** What a player plays, from what it had saved. An address was played instead of a file. `oldFiles` are the objects of the files. */
export function sourceFromSaved(outputs: LiveObject["outputs"], owner: string, oldFiles: ReadonlyMap<string, LiveObject>): string {
  const value = (output: string) => String(outputs[output]?.value ?? "");
  if (outputs.source) return value("source");
  const address = value("address").trim();
  if (address !== "") return address;
  const id = value("file").slice(owner.length + 1);
  const format = oldFiles.get(id)?.outputs.format?.value;
  return format === undefined ? "" : `${soundsStart}${id.slice(id.indexOf("/") + 1)}.${format}`;
}

/** Only an owner that has announced an object can remove it. Call it when the players have saved what they play. The files themselves stay where they are. */
export function removeOldFiles(f1: Client, oldFiles: ReadonlyMap<string, LiveObject>): void {
  for (const id of oldFiles.keys()) f1.announce(id, { type: [oldFileType], persist: true }).remove();
}
