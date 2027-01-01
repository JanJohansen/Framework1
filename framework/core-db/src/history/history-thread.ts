/**
 * The thread that history has for itself, started by `createHistoryKeeper`. It carries out one question at a
 * time, and compacts what is old in between.
 */
import type { HistoryRequest } from "@f1/protocol";
import { isDiskFull } from "../disk-full.ts";
import type { RenamedOwners } from "../renamed-owners.ts";
import type { PortSize } from "./port-size.ts";
import { openHistoryStorage, type HistoryChange, type HistoryStorage, type ToldHistory } from "./storage.ts";
import { createUnsavedChanges } from "./unsaved-changes.ts";

declare const self: Worker;

/** Begins with `open`. That and `save` get no answer. The number is given back with the answer. */
export type HistoryQuestion =
  | { op: "open"; file: string; renamedOwners?: RenamedOwners }
  | { op: "save"; changes: readonly HistoryChange[] }
  | { op: "read"; question: number; address: string; request: HistoryRequest }
  | { op: "remove"; question: number; target: string }
  | { op: "missing"; question: number; addresses: readonly string[]; end: number }
  | { op: "fill"; question: number; address: string; told: ToldHistory }
  | { op: "askAgain"; question: number }
  | { op: "size"; question: number }
  | { op: "sizes"; question: number }
  | { op: "close"; question: number };

export type HistoryAnswer =
  | { op: "answer"; question: number; data?: unknown; error?: string }
  /** What is wrong with saving, or nothing when it works again. */
  | { op: "problem"; problem: string | undefined; isDiskFull?: boolean };

const minute = 60_000;
const compactEvery = 60 * minute;
/** The pause between two ports, in milliseconds, so that the thread is mostly free while it compacts. */
const pause = 5;
/** How long it counts at a time, in milliseconds, when it is asked how much there is of each port. */
const countedFor = 50;

const answer = (message: HistoryAnswer) => self.postMessage(message);
let file: string | undefined;
let renamedOwners: RenamedOwners | undefined;
let storage: HistoryStorage | undefined;
let isClosed = false;
const unsaved = createUnsavedChanges();

/** Tries again each time if the file could not be opened, since the disk can have become free again. */
function opened(): HistoryStorage {
  return (storage ??= openHistoryStorage(file, undefined, renamedOwners));
}

/** Does nothing, and opens no file, when everything has been saved. */
function saveWaiting() {
  unsaved.saveWith((changes) => opened().save(changes));
}

/** Tells whether saving works, since nobody waits for an answer to that. */
function saving(carryOut: () => void) {
  try {
    carryOut();
    answer({ op: "problem", problem: undefined });
  } catch (error) {
    answer({ op: "problem", problem: isDiskFull(error) ? "History cannot be saved, since the disk is full" : `History cannot be saved: ${textOf(error)}`, isDiskFull: isDiskFull(error) });
  }
}

function carryOut(asked: Exclude<HistoryQuestion, { op: "open" | "save" | "sizes" }>): unknown {
  switch (asked.op) {
    case "read":
      return opened().read(asked.address, asked.request, Date.now());
    case "remove":
      return opened().remove(asked.target, Date.now());
    case "missing":
      return opened().missing(asked.addresses, asked.end, Date.now());
    case "fill":
      return opened().fill(asked.address, asked.told);
    case "askAgain":
      return opened().askAgain();
    case "size":
      return opened().size();
    case "close":
      isClosed = true;
      return storage?.close(Date.now());
  }
}

self.onmessage = ({ data }: MessageEvent<HistoryQuestion>) => {
  if (data.op === "open") {
    ({ file, renamedOwners } = data);
    return;
  }
  if (data.op === "save") unsaved.add(data.changes);
  // Also before a question, so that what could not be saved before is in the answer.
  saving(saveWaiting);
  if (data.op === "save") return;
  if (data.op === "sizes") return countPorts(data.question);
  try {
    answer({ op: "answer", question: data.question, data: carryOut(data) });
  } catch (error) {
    answer({ op: "answer", question: data.question, error: textOf(error) });
  }
};

/** Counts a little at a time, so that what is saved and asked for meanwhile does not wait. */
function countPorts(question: number) {
  let sizes: PortSize[] | undefined;
  try {
    // While it is being closed, there is no file to count in.
    sizes = isClosed ? [] : opened().sizes(Date.now(), countedFor);
  } catch (error) {
    return answer({ op: "answer", question, error: textOf(error) });
  }
  if (sizes === undefined) setTimeout(countPorts, pause, question);
  else answer({ op: "answer", question, data: sizes });
}

function compactNext() {
  if (isClosed) return;
  let isMore = false;
  saving(() => (isMore = opened().compactNext(Date.now())));
  setTimeout(compactNext, isMore ? pause : compactEvery);
}
setTimeout(compactNext, minute);
setInterval(() => {
  if (isClosed) return;
  saving(() => {
    saveWaiting();
    opened().running(Date.now());
  });
}, minute);

function textOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
