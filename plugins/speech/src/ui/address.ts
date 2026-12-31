/** What the web address says about the view: which part is open, and which voice or snippet in it. */

export const parts = [
  { value: "voices", name: "Voices" },
  { value: "snippets", name: "Snippets" },
  { value: "flows", name: "In flows" },
  { value: "browser", name: "This browser" },
  { value: "models", name: "Models" },
] as const;
export type Part = (typeof parts)[number]["value"];

export interface SpeechPlace {
  readonly part: Part;
  /** The ID of the voice or the snippet that is open. */
  readonly open?: string;
  /** Whether a new one is being made. */
  readonly isNew?: boolean;
}

/** `voices`, `voices:new` or `voices:open=voice/anna`. What cannot be understood is left out. */
export function placeIn(path = ""): SpeechPlace {
  const [first, ...rest] = path.split(":");
  const part = parts.find(({ value }) => value === first)?.value ?? "voices";
  const open = rest.find((each) => each.startsWith("open="))?.slice("open=".length);
  if (open) return { part, open: `speech/${decodeURIComponent(open)}` };
  return rest.includes("new") ? { part, isNew: true } : { part };
}

export function pathOf({ part, open, isNew }: SpeechPlace): string {
  if (open !== undefined) return `${part}:open=${open.replace(/^speech\//, "").replace(/[%:=]/g, encodeURIComponent)}`;
  return isNew ? `${part}:new` : part;
}
