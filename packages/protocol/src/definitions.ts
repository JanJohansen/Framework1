/** The name and version of an object type or a value type, such as `lamp@1` or `hue.lamp@1`. */
const typeName = /^[^\s/:@]+@[1-9]\d*$/;

export function isTypeName(value: unknown): value is string {
  return typeof value === "string" && typeName.test(value);
}

/** The name of a value type, or the name with options, such as `{ type: "number@1", unit: "W" }`. */
export type ValueType = string | { readonly type: string; readonly [option: string]: unknown };

/** What a port can be, besides what the object is for. */
export const portGroups = ["setting", "measurement"] as const;
export type PortGroup = (typeof portGroups)[number];

export interface OutputDefinition {
  readonly portType: "state" | "event" | "stream";
  /** Only an event can be without one, when it carries no data. */
  readonly valueType?: ValueType;
  /** What people call it, such as `Power-on level`. Without it, the Explorer makes a name from the ID of the port. */
  readonly name?: string;
  readonly description?: string;
  /** Whether it is a setting, such as a brightness after a power cut, or a measurement, such as the signal strength. Such ports are listed under a heading of their own. Left out for what the object is for. */
  readonly group?: PortGroup;
  /** The policy that the author suggests for recording it, such as `measurement`. An administrator can decide something else. */
  readonly recording?: string;
}

/** An input that others can set. Streams are not built yet. */
export interface InputDefinition {
  readonly portType: "state";
  readonly valueType: ValueType;
  /** What people call it, such as `Power-on level`. Without it, the Explorer makes a name from the ID of the port. */
  readonly name?: string;
  readonly description?: string;
  /** Whether it is a setting, such as a brightness after a power cut, or a measurement, such as the signal strength. Such ports are listed under a heading of their own. Left out for what the object is for. */
  readonly group?: PortGroup;
}

/** One of the named arguments of a call. */
export interface ArgumentDefinition {
  readonly valueType: ValueType;
  readonly description?: string;
  /** Whether it can be left out. */
  readonly optional?: boolean;
}

/** Something that others can ask an object to do. */
export interface CallDefinition {
  /** What people call it, such as `Power-on level`. Without it, the Explorer makes a name from the ID of the port. */
  readonly name?: string;
  readonly description?: string;
  /** Whether it is a setting, such as a brightness after a power cut, or a measurement, such as the signal strength. Such ports are listed under a heading of their own. Left out for what the object is for. */
  readonly group?: PortGroup;
  readonly arguments?: { readonly [name: string]: ArgumentDefinition };
  /** The value type of what the caller gets. Left out when there is nothing to get. */
  readonly result?: ValueType;
  /** Whether F1 refuses it for everybody but administrators, before the owner hears of it. */
  readonly forAdministrators?: boolean;
}

/** Whether F1 has reserved the name, such as `f1Timeout`, so that it never clashes with an argument of a type. */
export function isReservedArgument(name: string): boolean {
  return name.startsWith("f1");
}

/** One field of the configuration that an object has. A text can be secret, so that only its owner sees it. */
export interface ConfigDefinition {
  readonly valueType: ValueType;
  /** Used until an administrator sets the field. Must fit the value type. */
  readonly default?: unknown;
  /** What people call it. Without it, the Explorer makes a name from the name of the field. */
  readonly name?: string;
  readonly description?: string;
  /** Only a text (`string@1`) can be secret. Others see only whether it is set. */
  readonly secret?: boolean;
}

/** What a type, or a single object, says about its ports. */
export interface Definition {
  readonly inputs?: { readonly [name: string]: InputDefinition };
  readonly outputs?: { readonly [name: string]: OutputDefinition };
  readonly calls?: { readonly [name: string]: CallDefinition };
  /** Only on an object that represents a value type: what the value type is based on. */
  readonly valueType?: ValueType;
  /** The configuration fields that the owner describes, such as the time that a lamp takes to fade. */
  readonly config?: { readonly [name: string]: ConfigDefinition };
}
