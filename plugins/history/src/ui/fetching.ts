import { momentText, type LiveObject } from "@f1/sdk";

/** How far the fetching of earlier history is, for a person. */
export interface Fetching {
  readonly text: string;
  /** Only while something is being fetched. Empty when it is not known how much is done. */
  readonly bar?: { readonly done?: number; readonly all?: number };
}

/** Reads it from the outputs of `f1/history`. */
export function fetchingOf(outputs: LiveObject["outputs"] | undefined): Fetching {
  const numberIn = (name: string) => outputs?.[name]?.value as number | undefined;
  const [left, done, waiting, finishedAt] = [numberIn("toFetch") ?? 0, numberIn("fetched") ?? 0, numberIn("waiting") ?? 0, numberIn("fetchedAt")];
  const failed = ((outputs?.notFetched?.value as unknown[] | undefined) ?? []).length;
  // The server can be older than the page, and then it does not tell how many are done.
  if (left > 0 && numberIn("fetched") === undefined) return { text: `Fetching. ${left} outputs are left`, bar: {} };
  if (left > 0) return { text: `Fetching. ${done} of ${done + left} outputs are done`, bar: { done, all: done + left } };
  if (waiting > 0) return { text: `Not finished. ${waiting} ${waiting === 1 ? "output waits" : "outputs wait"} for a plugin that does not answer now. F1 tries again each minute` };
  if (finishedAt === undefined) return { text: "F1 has just started, and looks for what is missing in a minute" };
  return { text: `${failed > 0 ? "Finished, except for what could not be fetched" : "Everything is fetched"}. Last done ${momentText(finishedAt, "minutes")}` };
}
