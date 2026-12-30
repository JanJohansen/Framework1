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
