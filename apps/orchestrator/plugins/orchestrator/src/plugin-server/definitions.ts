import { defineType, F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { modes, type Mode } from "@orchestrator/sdk";
import { definitionTypeName, type Definition } from "../types/own-types.ts";

const longText = { type: "string@1", maxLength: 20_000 } as const;
const shortText = { type: "string@1", maxLength: 200 } as const;
const fields = {
  role: { valueType: shortText, name: "Role", description: "What it is, in a few words, such as developer" },
  canDo: { valueType: { type: "string@1", maxLength: 1000 }, name: "What it can do", description: "What others can give it, which its colleagues are told" },
  instructions: { valueType: longText, name: "Instructions", description: "What it is always told, before its task" },
  harness: { valueType: shortText, name: "Harness", description: "The plugin of the harness type, such as simple-harness" },
  models: { valueType: { type: "list@1", items: "string@1" }, name: "Models", description: "The first that can be used is used. Without any, it is the one that is loaded" },
  mode: { valueType: { type: "enum@1", choices: modes }, name: "Permission mode", description: "What it does without asking" },
  textToSpeech: { valueType: shortText, optional: true, name: "Text to speech", description: "The ID of the text to speech that reads its answers aloud. Without one, it is the default of the plugin Speech" },
} as const;
const fieldNames = Object.keys(fields) as (keyof Definition)[];
const asPort = <Field extends object>({ optional: _, ...field }: Field & { optional?: boolean }) => ({ ...field, portType: "state" }) as unknown as Omit<Field, "optional"> & { portType: "state" };

const definitionType = defineType({
  name: definitionTypeName,
  names: { one: "Agent definition", several: "Agent definitions" },
  description: "What an agent is to be. It can be used for many agents",
  outputs: {
    role: asPort(fields.role), canDo: asPort(fields.canDo), instructions: asPort(fields.instructions),
    harness: asPort(fields.harness), models: asPort(fields.models), mode: asPort(fields.mode), textToSpeech: asPort(fields.textToSpeech),
  },
  calls: {
    save: { name: "Save", description: "Agents get new instructions when they begin a new session", forAdministrators: true, arguments: { name: { valueType: shortText }, ...fields } },
    remove: { name: "Remove", description: "Only when no agent uses it", forAdministrators: true },
  },
});

const makerType = defineType({
  name: "orchestrator.agent-definitions@1",
  names: { one: "Maker of agent definitions" },
  isSystem: true,
  description: "Makes agent definitions",
  outputs: { made: { portType: "state", valueType: "number@1", name: "Made", description: "How many have ever been made. The number of one that is removed is not used again" } },
  calls: { create: { name: "Make an agent definition", description: "Returns its ID", forAdministrators: true, arguments: { name: { valueType: shortText }, ...fields }, result: "string@1" } },
});

export interface NamedDefinition extends Definition {
  readonly name: string;
}

/** The agent definitions. Get them with `startDefinitions`, which announces those from the last time. */
export interface Definitions {
  get(id: string): NamedDefinition | undefined;
  /** Returns the ID of the new one. */
  make(given: NamedDefinition): string;
}

export interface DefinitionsOptions {
  /** The objects from the last time, by their IDs. */
  readonly saved: ReadonlyMap<string, LiveObject>;
  onChanged(id: string, now: NamedDefinition, before: NamedDefinition): void;
  /** The names of the agents and team definitions that use it, which keep it from being removed. */
  usersOf(id: string): readonly string[];
}

export function startDefinitions(f1: Client, { saved, onChanged, usersOf }: DefinitionsOptions): Definitions {
  const definitions = new Map<string, NamedDefinition>();

  function start(id: string, first: NamedDefinition) {
    definitions.set(id, first);
    const object = f1.announce(id.slice(f1.name.length + 1), {
      type: [definitionType],
      persist: true,
      ...described(first),
      onCall: {
        save(given) {
          const before = definitions.get(id)!;
          const now = readDefinition(given);
          definitions.set(id, now);
          object.patch(described(now));
          onChanged(id, now, before);
        },
        remove() {
          const users = usersOf(id);
          if (users.length > 0) throw new F1Error("conflict", `It is used by ${users.join(", ")}`);
          definitions.delete(id);
          object.remove();
        },
      },
    });
  }

  let made = (saved.get(`${f1.name}/definitions`)?.outputs.made?.value as number | undefined) ?? 0;
  const maker = f1.announce("definitions", {
    type: [makerType],
    name: "Agent definitions",
    persist: true,
    outputs: { made: { value: made } },
    onCall: {
      create: (given) => make(given),
    },
  });
  function make(given: NamedDefinition): string {
    const definition = readDefinition(given);
    const id = `${f1.name}/definition-${++made}`;
    maker.patch({ outputs: { made: { value: made } } });
    start(id, definition);
    return id;
  }
  for (const [id, { type, name, outputs }] of saved) {
    if (type.includes(definitionTypeName)) start(id, { name: name ?? id, ...(Object.fromEntries(fieldNames.map((field) => [field, outputs[field]?.value])) as unknown as Definition) });
  }
  return { get: (id) => definitions.get(id), make };
}

function described({ name, role, canDo, instructions, harness, models, mode, textToSpeech }: NamedDefinition) {
  return { name, outputs: { role: { value: role }, canDo: { value: canDo }, instructions: { value: instructions }, harness: { value: harness }, models: { value: [...models] }, mode: { value: mode }, textToSpeech: { value: textToSpeech ?? "" } } };
}

function readDefinition(given: { name: string; role: string; canDo: string; instructions: string; harness: string; models: readonly string[]; mode: Mode; textToSpeech?: string }): NamedDefinition {
  const { role, canDo, instructions, harness, models, mode, textToSpeech = "" } = given;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(harness)) throw new F1Error("invalid", "Choose a harness");
  return { name: nameFrom(given.name, "An agent definition"), role: role.trim(), canDo: canDo.trim(), instructions: instructions.trim(), harness, models: models.map((model) => model.trim()).filter(Boolean), mode, textToSpeech: textToSpeech.trim() };
}
