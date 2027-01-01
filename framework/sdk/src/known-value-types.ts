/**
 * What the page knows of the value types of plugins: what each is based on, and how the plugin that has made it wants its values to be set and written. An object only has the name of such a type, and
 * `standardTypeOf`, `controlFor` and `valueText` look here for the rest. Outside a page nobody has given anything, so there is only the name.
 */
export interface KnownValueType {
  /** What it is based on, which can be another one that is known by its name. */
  readonly valueType?: unknown;
  /** The Vue component that sets a value, ready to be shown anywhere. */
  readonly control?: object;
  /** Writes a value as a text. */
  readonly text?: (value: any) => string;
}

/** Looks one up by its name, such as `heating.level@1`. */
export type FindValueType = (name: string) => KnownValueType | undefined;

/**
 * Where the page puts it. Each plugin on the page has its own copy of this code, and the functions that need it are called outside components too, so it is in none of them. The name stays the same, and
 * so does the interface of what is there.
 */
const place = Symbol.for("f1:value-types@1");
const shared = globalThis as { [place]?: FindValueType };

/** For the page: decides what is known from now on. What it returns ends that, unless somebody else has decided it since. */
export function provideValueTypes(find: FindValueType): () => void {
  shared[place] = find;
  return () => {
    if (shared[place] === find) delete shared[place];
  };
}

/** The name of a value type. One of a plugin can have options too, such as `{ type: "audio.source@1", folder: "music/Jazz/" }`, which its control gets. Those of a standard one are kept in `last`. */
function nameIn(valueType: unknown): unknown {
  const type = (valueType as { type?: unknown } | null | undefined)?.type;
  return typeof type === "string" && type.includes(".") ? type : valueType;
}

/** A value type by its name, and then those that it is based on, up to one of the standard ones. `last` is that one, or a name that nobody knows. */
export function followValueType(valueType: unknown): { readonly known: readonly KnownValueType[]; readonly names: readonly string[]; readonly last: unknown } {
  const names: string[] = [];
  const known: KnownValueType[] = [];
  let last = valueType;
  while (true) {
    const isDefinition = typeof last === "object" && last !== null && "valueType" in last;
    const name = isDefinition ? (last as { name?: unknown }).name : nameIn(last);
    // Two that are based on each other would never end.
    if (typeof name !== "string" || names.includes(name)) return { known, names, last };
    const found = shared[place]?.(name);
    names.push(name);
    if (found) known.push(found);
    const base = isDefinition ? (last as { valueType: unknown }).valueType : found?.valueType;
    if (base === undefined) return { known, names, last };
    last = base;
  }
}

/** The control that a plugin has made for a value type, or for one that it is based on. */
export function ownControlOf(valueType: unknown): object | undefined {
  return followValueType(valueType).known.find(({ control }) => control !== undefined)?.control;
}

/** A value as a plugin writes it. `undefined` when no plugin has said how, or when it fails, and the value is then written as those of the type that it is based on. */
export function ownValueText(value: unknown, valueType: unknown): string | undefined {
  if (value === undefined || value === null || valueType === undefined) return undefined;
  const { text } = followValueType(valueType).known.find((each) => each.text !== undefined) ?? {};
  try {
    return text?.(value);
  } catch (error) {
    console.error("A plugin could not write a value as a text:", error);
    return undefined;
  }
}
