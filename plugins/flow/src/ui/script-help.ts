import type { ScriptPort, Settings } from "../types/node-types.ts";

/** A small piece of code that shows how something is written, with the ports of the script that the user is working on. */
export interface ScriptExample {
  readonly title: string;
  readonly code: string;
}

/** What there is an example of for a script with these ports, in the order in which one would need it. */
export function examplesFor(settings: Settings): ScriptExample[] {
  const portsIn = (list: string) => (settings[list] ?? []) as readonly ScriptPort[];
  return [
    ...portsIn("inputs").flatMap(({ name }) => [
      { title: `When ${name} changes`, code: `inputs.${name}.onChange((value) => {\n  log("${name} is now", value);\n});` },
      { title: `Each time ${name} is set, also to the same value`, code: `inputs.${name}.onSet((value) => {\n  log("${name} was set to", value);\n});` },
    ]),
    ...portsIn("calls").map(({ name, valueType }) => {
      const value = valueType === "none" ? "" : "value";
      return { title: `When ${name} is called`, code: `calls.${name}.onCall((${value}) => {\n  log("${name} was called"${value && ", value"});\n});` };
    }),
    ...portsIn("outputs").map(({ name, valueType }) => ({ title: `Set ${name}`, code: `outputs.${name}.value = ${exampleValues[valueType] ?? "null"};` })),
    ...portsIn("events").map(({ name, valueType }) => ({ title: `Send ${name}`, code: `outputs.${name}.emit(${valueType === "none" ? "" : exampleValues[valueType]});` })),
    { title: "Write to the log", code: `log("This is written in the log");` },
    { title: "Do something later", code: `setTimeout(() => {\n  log("Ten seconds later");\n}, 10 * 1000);` },
    { title: "Do something again and again", code: `setInterval(() => {\n  log("Another minute has gone");\n}, 60 * 1000);` },
  ];
}

const exampleValues: Readonly<Record<string, string>> = { "boolean@1": "true", "number@1": "1", "string@1": `"text"`, "json@1": `{ name: "value" }` };

/**
 * Puts the example in the code on lines of its own, indented like what is around it. It comes after the line where the user was last, or else at the
 * beginning of `setup`, which is made when it is missing. Returns the new code, and where the example ends.
 */
export function insertExample(code: string, example: string, place?: number): { code: string; place: number } {
  const lines = code.split("\n");
  let line = place === undefined ? lines.findIndex((each) => /\bsetup\b.*\{\s*$/.test(each)) : code.slice(0, place).split("\n").length - 1;
  if (line === -1) {
    const before = code.trimEnd();
    lines.splice(0, lines.length, ...(before === "" ? [] : [...before.split("\n"), ""]), "function setup() {", "}", "");
    line = lines.length - 3;
  }
  const at = lines[line]!;
  const indentation = at.match(/^\s*/)![0] + (/[{(\[]\s*$/.test(at) ? "  " : "");
  const added = example.split("\n").map((each) => indentation + each);
  // An empty line is where the user made room for it.
  const isEmpty = at.trim() === "";
  lines.splice(isEmpty ? line : line + 1, isEmpty ? 1 : 0, ...added);
  const last = line + added.length - (isEmpty ? 1 : 0);
  return { code: lines.join("\n"), place: lines.slice(0, last + 1).join("\n").length };
}
