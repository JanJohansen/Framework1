import { describedConfig, errorOutput, F1Error, type ConfigDefinition, type Definition } from "@f1/protocol";

/**
 * The outputs, inputs and calls that an object has, as its types and its own definition say, and the output `error`, which every object has. Only what is described is
 * here, so an output that the object does not have right now can still be listed, and the value comes from the object itself.
 */
export interface Described {
  readonly outputs: NonNullable<Definition["outputs"]>;
  readonly inputs: NonNullable<Definition["inputs"]>;
  readonly calls: NonNullable<Definition["calls"]>;
  /** The configuration fields of the types and of the object, which the Explorer shows as controls. */
  readonly config: Record<string, ConfigDefinition>;
  /** What the object is for: its own description, or else that of the first of its types that has one. */
  readonly description?: string;
}

/** The types that every object of a type has, and that describe the ports of others. A type object has no ports of its own. */
const typeOfTypes = ["type@1", "value-type@1"];

/**
 * Puts together what the types of an object, and its own definition, say about its ports. `get` asks F1 for an address, and
 * fails with `not-found` for an object that does not exist, which is passed on. A type that does not exist is left out, since the
 * rest is still useful. A type object is described as having no ports.
 */
export async function describeObject(get: (address: string) => Promise<unknown>, id: string): Promise<Described> {
  const object = (await get(id)) as { type: string[]; description?: string; definition?: Definition };
  const described = { outputs: {}, inputs: {}, calls: {}, config: {}, ...(object.description && { description: object.description }) } as { description?: string; outputs: Record<string, unknown>; inputs: Record<string, unknown>; calls: Record<string, unknown>; config: Record<string, ConfigDefinition> };
  if (object.type.some((name) => typeOfTypes.includes(name))) return described as Described;

  const types = await Promise.all(object.type.map((name) => get(`type/${name}`).catch((error: unknown) => (isMissing(error) ? undefined : Promise.reject(error)))));
  described.description ??= (types as ({ description?: string } | undefined)[]).find((type) => type?.description)?.description;
  if (described.description === undefined) delete described.description;
  const typeDefinitions = new Map(object.type.map((name, index) => [name, (types[index] as { definition?: Definition } | undefined)?.definition]));
  described.config = describedConfig({ type: object.type, definition: object.definition }, (name) => typeDefinitions.get(name));
  // The definitions of the types come first, and the object's own last, so that it can say more about itself.
  for (const definition of [...types, object] as ({ definition?: Definition } | undefined)[]) {
    const own = definition?.definition;
    if (!own) continue;
    Object.assign(described.outputs, own.outputs);
    Object.assign(described.inputs, own.inputs);
    Object.assign(described.calls, own.calls);
  }
  // The last one, since it seldom has something to say.
  described.outputs.error = errorOutput;
  return described as Described;
}

function isMissing(error: unknown): boolean {
  return error instanceof F1Error && error.code === "not-found";
}
