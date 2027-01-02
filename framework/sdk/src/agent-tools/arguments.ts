import type { Tool } from "./tool.ts";

type Schema = {
  readonly type?: string;
  readonly enum?: readonly unknown[];
  readonly items?: Schema;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly maxLength?: number;
};

/** What is wrong with the arguments that a model has written for a tool, in words for the model, or `undefined` when they fit its schema. */
export function problemWithArguments({ properties, required = [] }: Tool["inputSchema"], given: Readonly<Record<string, unknown>>): string | undefined {
  const names = Object.keys(properties);
  const missing = required.filter((name) => given[name] === undefined);
  if (missing.length > 0) return `The argument ${missing.join(", ")} is missing`;
  const unknown = Object.keys(given).filter((name) => !names.includes(name));
  if (unknown.length > 0) return `There is no argument ${unknown.join(", ")}. The arguments are ${names.join(", ") || "none"}`;
  for (const [name, value] of Object.entries(given)) {
    const problem = value === undefined ? undefined : problemWith(value, properties[name] as Schema);
    if (problem !== undefined) return `The argument ${name} ${problem}`;
  }
  return undefined;
}

function problemWith(value: unknown, { type, enum: choices, items, minItems = 0, maxItems = Infinity, minimum = -Infinity, maximum = Infinity, maxLength = Infinity }: Schema): string | undefined {
  if (choices && !choices.includes(value)) return `must be one of ${choices.join(", ")}`;
  switch (type) {
    case undefined:
      return undefined;
    case "array":
      if (!Array.isArray(value)) return "must be a list";
      if (value.length < minItems || value.length > maxItems) return `must have ${minItems} to ${maxItems} items`;
      return items && value.map((item) => problemWith(item, items)).find((problem) => problem !== undefined);
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value) ? undefined : "must be an object";
    case "integer":
    case "number":
      if (typeof value !== "number" || (type === "integer" && !Number.isInteger(value))) return `must be ${type === "integer" ? "a whole number" : "a number"}`;
      return value < minimum || value > maximum ? `must be between ${minimum} and ${maximum}` : undefined;
    case "string":
      if (typeof value !== "string") return "must be a string";
      return value.length > maxLength ? `must have at most ${maxLength} characters` : undefined;
    default:
      return typeof value === type ? undefined : `must be a ${type}`;
  }
}
