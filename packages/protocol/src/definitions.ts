/** The name and version of an object type or a value type, such as `lamp@1` or `hue.lamp@1`. */
const typeName = /^[^\s/:@]+@[1-9]\d*$/;

export function isTypeName(value: unknown): value is string {
  return typeof value === "string" && typeName.test(value);
}

/** The name of a value type, or the name with options, such as `{ type: "number@1", unit: "W" }`. */
export type ValueType = string | { readonly type: string; readonly [option: string]: unknown };

export interface OutputDefinition {
  readonly portType: "state" | "event" | "stream";
  /** Only an event can be without one, when it carries no data. */
  readonly valueType?: ValueType;
  readonly description?: string;
}

/** What a type, or a single object, says about its ports. */
export interface Definition {
  readonly outputs?: { readonly [name: string]: OutputDefinition };
  /** Only on an object that represents a value type: what the value type is based on. */
  readonly valueType?: ValueType;
}
