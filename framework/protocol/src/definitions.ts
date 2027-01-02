/** The name and version of an object type or a value type, such as `lamp@1` or `hue.lamp@1`. */
const typeName = /^[^\s/:@]+@[1-9]\d*$/;

export function isTypeName(value: unknown): value is string {
  return typeof value === "string" && typeName.test(value);
}

/** The name of a value type, or the name with options, such as `{ type: "number@1", unit: "W" }`. */
export type ValueType = string | { readonly type: string; readonly [option: string]: unknown };

/** What a port can be, besides what the object is for. */
export const portGroups = ["setting", "connection"] as const;
export type PortGroup = (typeof portGroups)[number];

export interface OutputDefinition {
  readonly portType: "state" | "event" | "stream";
  /** Only an event can be without one, when it carries no data. */
  readonly valueType?: ValueType;
  /** Display name, such as `Power-on level`. Without it, the Explorer makes a name from the ID of the port. */
  readonly name?: string;
  readonly description?: string;
  /** `setting` for a port that is a setting, such as a brightness after a power cut, and `connection` for how well the object is reached, such as the strength of its signal. Such ports are listed under headings of their own. Left out for what the object is for. */
  readonly group?: PortGroup;
  /** Whether the author suggests to record it. An administrator can decide something else, and how long it is kept follows from the value type. */
  readonly recording?: boolean;
}

/** The output that every object has, and that no type mentions: what is wrong with the object, or an empty list. */
export const errorOutput = { portType: "state", valueType: { type: "list@1", items: "string@1" }, name: "Error", description: "What is wrong with it, with one text for each problem. Empty when nothing is" } as const satisfies OutputDefinition;

/** An input that others can set, or one that takes a stream. */
export interface InputDefinition {
  readonly portType: "state" | "stream";
  readonly valueType: ValueType;
  /** Display name, such as `Power-on level`. Without it, the Explorer makes a name from the ID of the port. */
  readonly name?: string;
  readonly description?: string;
  /** `setting` for a port that is a setting, such as a brightness after a power cut, and `connection` for how well the object is reached, such as the strength of its signal. Such ports are listed under headings of their own. Left out for what the object is for. */
  readonly group?: PortGroup;
  /** Only for a stream input: whether several can send to it at the same time. The owner gets each as a stream of its own. Otherwise, a second sender gets `busy`. */
  readonly severalSenders?: boolean;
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
  /** Display name, such as `Power-on level`. Without it, the Explorer makes a name from the ID of the port. */
  readonly name?: string;
  readonly description?: string;
  /** `setting` for a port that is a setting, such as a brightness after a power cut, and `connection` for how well the object is reached, such as the strength of its signal. Such ports are listed under headings of their own. Left out for what the object is for. */
  readonly group?: PortGroup;
  readonly arguments?: { readonly [name: string]: ArgumentDefinition };
  /** The value type of what the caller gets. Left out when there is nothing to get. */
  readonly result?: ValueType;
  /** How much access to the object it needs. F1 refuses it for others, before the owner hears of it. Left out for an ordinary call, which needs `use`. */
  readonly accessLevel?: "use" | "change" | "administer";
  /** Means that it needs `administer`, as in plugins from before F1 had roles. Use `accessLevel` instead. */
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

/** What people call one object of a type, such as "Lamp", and several, such as "Lamps". */
export interface TypeNaming {
  readonly one: string;
  /** Left out when it is the same as for one. */
  readonly several?: string;
}

/** What a type, or a single object, says about its ports. */
export interface Definition {
  /** Only on an object that represents a type of object. */
  readonly names?: TypeNaming;
  /** Only on an object that represents a type of object: whether the objects are only there for F1 or a plugin to work, such as one that makes dashboards. Lists leave such objects out until somebody asks for them. */
  readonly isSystem?: boolean;
  readonly inputs?: { readonly [name: string]: InputDefinition };
  readonly outputs?: { readonly [name: string]: OutputDefinition };
  readonly calls?: { readonly [name: string]: CallDefinition };
  /** Only on an object that represents a value type: what the value type is based on. */
  readonly valueType?: ValueType;
  /** The configuration fields that the owner describes, such as the time that a lamp takes to fade. */
  readonly config?: { readonly [name: string]: ConfigDefinition };
}
