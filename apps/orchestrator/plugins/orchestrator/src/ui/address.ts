/** The parts of the view, in the order of their buttons. `path` is what the web address has, such as `#/orchestrator/debugger`. */
export const parts = [
  { path: "overview", name: "Overview", about: "How much there is to do, and what waits for you" },
  { path: "agents", name: "Agents", about: "Each agent with its conversation" },
  { path: "teams", name: "Teams", about: "Each team with its graph and its board" },
  { path: "debugger", name: "Debugger", about: "Who did what and when" },
  { path: "configuration", name: "Configuration", about: "What each agent is to be" },
] as const;
export type PartPath = (typeof parts)[number]["path"];

/** Where the user is: a part, and what is selected in it, if anything. An address that cannot be understood leads to the overview. */
export function placeIn(path: string | undefined): { readonly part: PartPath; readonly rest?: string } {
  const [first, ...others] = (path ?? "").split("/");
  const part = parts.find((each) => each.path === first)?.path;
  if (!part) return { part: "overview" };
  const rest = others.join("/");
  return rest ? { part, rest } : { part };
}

/** The types of entries that the debugger can show, in the order of its filters. */
export const entryTypes = [
  { type: "message", name: "Messages" },
  { type: "request", name: "Requests to a model" },
  { type: "tool", name: "Tools and commands" },
  { type: "question", name: "Questions" },
] as const;
export type ShownType = (typeof entryTypes)[number]["type"];

/** What is seen in the debugger. */
export interface DebuggerPlace {
  /** The position of the entry that is selected. Without one, it is the latest. */
  readonly entry?: number;
  /** Which types are shown. */
  readonly types: readonly ShownType[];
}

/** Such as `debugger/12:show=message-tool`. Without `show`, all types are shown. */
export function debuggerPath({ entry, types }: DebuggerPlace): string {
  const isAll = types.length === entryTypes.length;
  return `debugger${entry !== undefined ? `/${entry}` : isAll ? "" : "/"}${isAll ? "" : `:show=${types.join("-")}`}`;
}

/** Reads what the address has after `debugger/`. */
export function debuggerPlaceIn(rest: string | undefined): DebuggerPlace {
  const [entry = "", settings = ""] = (rest ?? "").split(":");
  const shown = /^show=(.*)$/.exec(settings)?.[1]?.split("-");
  const all = entryTypes.map(({ type }) => type);
  return { ...(/^\d+$/.test(entry) && { entry: Number(entry) }), types: shown ? all.filter((type) => shown.includes(type)) : all };
}

/** What is seen of an agent, such as `agents/member-3/12` with the position of the entry that is selected. */
export const agentPath = (key: string, entry?: number) => `agents/${key}${entry !== undefined ? `/${entry}` : ""}`;
export function agentPlaceIn(rest: string | undefined): { readonly key?: string; readonly entry?: number } {
  const [key, entry] = (rest ?? "").split("/");
  return { ...(key && { key }), ...(entry && /^\d+$/.test(entry) && { entry: Number(entry) }) };
}

/** What is seen of a team, such as `teams/team-1/task-3` with the task or user request that is selected. */
export const teamPath = (team: string, job?: string) => `teams/${team}${job !== undefined ? `/${job}` : ""}`;
export function teamPlaceIn(rest: string | undefined): { readonly team?: string; readonly job?: string } {
  const [team, job] = (rest ?? "").split("/");
  return { ...(team && team !== "new" && { team }), ...(job && { job }) };
}
