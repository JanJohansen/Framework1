import { F1Error, frameworkName, isRecord, type PlainRecord } from "@f1/protocol";

const notBuilt = ["recording"];
const outputFields = ["value", "ts", "onDemand"];
const decidedByFramework = ["owner", "online"];
/** Parts that only an administrator changes. The owner never sends them, and an announcement must not remove them. */
export const administratorParts = ["config", "userTags"];

const ownerParts: Record<string, { isValid(value: unknown): boolean; form: string }> = {
  type: { isValid: (value) => isTextList(value) && value.length > 0, form: "a list with at least one type name" },
  name: { isValid: isRemovableText, form: "a text" },
  description: { isValid: isRemovableText, form: "a text" },
  tags: { isValid: isTags, form: "a list of texts for each tag" },
  persist: { isValid: (value) => value === null || typeof value === "boolean", form: "true or false" },
  inputs: { isValid: isInputs, form: "an object for each input, and its value cannot be null" },
  calls: { isValid: isCalls, form: "an empty object for each call" },
  outputs: { isValid: isOutputs, form: "an object for each output, with a number as ts" },
};

/** Only F1 itself has persistent objects until a plugin is given what was saved for it. */
export function refuseUnbuiltParts(data: unknown, from: string): void {
  if (!isRecord(data)) return;
  const unbuilt = from === frameworkName ? notBuilt : [...notBuilt, "persist"];
  const part = unbuilt.find((name) => Object.hasOwn(data, name));
  if (part) throw new F1Error("invalid", `"${part}" is not built yet`);
}

/** Checks what an owner has sent, and leaves out the parts that nobody knows. */
export function readOwnerParts(id: string, data: unknown): PlainRecord {
  if (!isRecord(data)) throw new F1Error("invalid", `The data of "${id}" must be an object`);
  const decided = decidedByFramework.find((name) => Object.hasOwn(data, name));
  if (decided) throw new F1Error("not-allowed", `"${decided}" of "${id}" is decided by Framework1`);
  for (const part of administratorParts) {
    if (Object.hasOwn(data, part)) throw new F1Error("not-allowed", `"${part}" of "${id}" is changed by an administrator, not by its owner`);
  }

  const parts: PlainRecord = {};
  for (const [name, { isValid, form }] of Object.entries(ownerParts)) {
    if (!Object.hasOwn(data, name)) continue;
    if (!isValid(data[name])) throw new F1Error("invalid", `"${name}" of "${id}" must be ${form}`);
    parts[name] = data[name];
  }
  if (!hasValidError(parts.outputs)) {
    throw new F1Error("invalid", `The output "error" of "${id}" must have a list of texts as its value, and cannot be removed`);
  }
  if (isRecord(parts.inputs)) parts.inputs = withOnlyValues(parts.inputs);
  if (isRecord(parts.calls)) parts.calls = Object.fromEntries(Object.entries(parts.calls).map(([name, call]) => [name, call && {}]));
  if (isRecord(parts.outputs)) parts.outputs = withKnownFields(id, parts.outputs);
  // Checked together with the types, since a patch can hold only a piece of a definition.
  if (Object.hasOwn(data, "definition")) parts.definition = data.definition;
  return parts;
}

/** Checks what a client asks of the inputs of an object that it does not own, and returns the values it asks for. */
export function readRequest(id: string, data: unknown): PlainRecord {
  if (!isRecord(data) || Object.keys(data).some((part) => part !== "inputs")) {
    throw new F1Error("not-allowed", `Only its owner can change anything but the inputs of "${id}"`);
  }
  const { inputs } = data;
  if (!isInputs(inputs) || Object.values(inputs).some((input) => input?.value === undefined)) {
    throw new F1Error("invalid", `"inputs" of "${id}" must have an object with a value for each input, and the value cannot be null`);
  }
  return withOnlyValues(inputs);
}

/** F1 sets the timestamp of an input itself. */
function withOnlyValues(inputs: PlainRecord): PlainRecord {
  const known = Object.entries(inputs).map(([name, input]) => [name, isRecord(input) && input.value !== undefined ? { value: input.value } : input && {}]);
  return Object.fromEntries(known);
}

function withKnownFields(id: string, outputs: PlainRecord): PlainRecord {
  const known: PlainRecord = {};
  for (const [name, output] of Object.entries(outputs)) {
    if (isRecord(output) && Object.hasOwn(output, "age")) {
      throw new F1Error("invalid", `"age", on the output "${name}" of "${id}", is not built yet`);
    }
    known[name] = isRecord(output) ? Object.fromEntries(Object.entries(output).filter(([field]) => outputFields.includes(field))) : output;
  }
  return known;
}

/** Tags of an object: a list of texts for each tag, and `null` removes a tag in a patch. */
export function isTags(value: unknown): boolean {
  return value === null || (isRecord(value) && Object.values(value).every((texts) => texts === null || isTextList(texts)));
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((text) => typeof text === "string");
}

function isRemovableText(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isInputs(value: unknown): value is Record<string, PlainRecord | null> {
  return isRecord(value) && Object.values(value).every((input) => input === null || (isRecord(input) && input.value !== null));
}

function isCalls(value: unknown): boolean {
  return isRecord(value) && Object.values(value).every((call) => call === null || isRecord(call));
}

function isOutputs(value: unknown): boolean {
  return isRecord(value) && Object.values(value).every((output) => output === null || isOutput(output));
}

function isOutput(output: unknown): boolean {
  return isRecord(output) && (output.ts === undefined || Number.isFinite(output.ts));
}

function hasValidError(outputs: unknown): boolean {
  if (!isRecord(outputs) || !Object.hasOwn(outputs, "error")) return true;
  const { error } = outputs;
  return isRecord(error) && (!Object.hasOwn(error, "value") || isTextList(error.value));
}
