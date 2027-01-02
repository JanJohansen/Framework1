import type { PortGroup, Removable } from "@f1/protocol";
import type { IncomingStream, OutgoingStream } from "./streams.ts";

/** The name and version of a type. A type that belongs to a plugin begins with its name: `hue.lamp@1`. */
export type TypeName = `${string}@${number}`;

/** A default value would look like a real measurement on an output, so it is refused. A configuration field has its default beside the value type. */
interface Options<Name extends string> {
  readonly type: Name;
  readonly default?: never;
}

interface Range<Name extends string, Limit> extends Options<Name> {
  readonly min?: Limit;
  readonly max?: Limit;
}

interface NumberOptions extends Range<"number@1", number> {
  readonly step?: number;
  readonly unit?: string;
}

interface StringOptions extends Options<"string@1"> {
  readonly maxLength?: number;
  readonly multiline?: boolean;
}

export interface Choice {
  readonly value: string;
  readonly name?: string;
  readonly description?: string;
}

interface EnumOptions extends Options<"enum@1"> {
  readonly choices: readonly Choice[];
}

interface ListOptions extends Options<"list@1"> {
  readonly items: ValueTypeReference;
  readonly maxItems?: number;
}

interface RecordOptions extends Options<"record@1"> {
  readonly fields: { readonly [name: string]: ValueTypeReference };
}

interface MediaOptions extends Options<"audio@1" | "video@1"> {
  /** What is offered, such as the sample rate of a sound or the resolution of a picture. */
  readonly formats?: readonly { readonly [property: string]: unknown }[];
}

interface BytesOptions extends Options<"bytes@1"> {
  readonly format?: string;
}

/** A value type with options, such as `{ type: "number@1", min: 0, max: 100, unit: "%" }`. */
export type ValueTypeOptions =
  | NumberOptions
  | StringOptions
  | EnumOptions
  | ListOptions
  | RecordOptions
  | MediaOptions
  | BytesOptions
  | Options<"boolean@1" | "json@1">
  | Range<"date@1" | "time@1", string>
  | Range<"date-time@1" | "duration@1", number>;

/** The value of each value type that means something without options. */
interface NamedValues {
  "boolean@1": boolean;
  "number@1": number;
  "string@1": string;
  /** Such as `2026-12-23`. */
  "date@1": string;
  /** Such as `14:30` or `14:30:15`. */
  "time@1": string;
  /** Milliseconds since 1970 in UTC. */
  "date-time@1": number;
  /** Milliseconds. */
  "duration@1": number;
  "json@1": unknown;
  "audio@1": unknown;
  "video@1": unknown;
  "bytes@1": unknown;
}

/**
 * What a port can have as its value type: the name of a standard one, one with options, or a definition
 * from `defineValueType`. A value type of another plugin can also be given by name, but its values are
 * then not known in the editor.
 */
export type ValueTypeReference = keyof NamedValues | `${string}.${TypeName}` | ValueTypeOptions | OwnValueTypeOptions | ValueTypeDefinition;

/**
 * A value type of a plugin with options, which the control from `defineValueRenderer` gets, such as `{ type: "audio.source@1", folder: "music/Jazz/" }`. An object uses it in its own `definition`, when its choices
 * depend on something. F1 does not check values against the options.
 */
export interface OwnValueTypeOptions {
  readonly type: `${string}.${TypeName}`;
  readonly [option: string]: unknown;
}

export interface ValueTypeDefinition {
  readonly name: TypeName;
  readonly description?: string;
  /** What it is based on. */
  readonly valueType: ValueTypeReference;
}

/** The values that fit a value type. */
export type ValueOf<Type> = Type extends keyof NamedValues
  ? NamedValues[Type]
  : Type extends { readonly valueType: infer Base }
    ? ValueOf<Base>
    : Type extends { readonly choices: readonly { readonly value: infer Value }[] }
      ? Value
      : Type extends { readonly items: infer Items }
        ? ValueOf<Items>[]
        : Type extends { readonly fields: infer Fields }
          ? { -readonly [Name in keyof Fields]: ValueOf<Fields[Name]> }
          : Type extends { readonly type: infer Name extends keyof NamedValues }
            ? NamedValues[Name]
            : unknown;

export interface StateDefinition {
  readonly portType: "state";
  readonly valueType: ValueTypeReference;
  /** Display name, such as `Power-on level`. Without it, the Explorer makes a name from the ID of the port. */
  readonly name?: string;
  readonly description?: string;
  /** `setting` for a port that is a setting, such as a brightness after a power cut, and `connection` for how well the object is reached, such as the strength of its signal. Such ports are listed under headings of their own. Left out for what the object is for. */
  readonly group?: PortGroup;
  /** `true` when it is worth recording. F1 finds how long it is kept from the value type. Otherwise, it is not recorded unless an administrator chooses so. Only for outputs. */
  readonly recording?: boolean;
}

export interface EventDefinition {
  readonly portType: "event";
  /** Left out when the event carries no data. */
  readonly valueType?: ValueTypeReference;
  /** Display name, such as `Power-on level`. Without it, the Explorer makes a name from the ID of the port. */
  readonly name?: string;
  readonly description?: string;
  /** `setting` for a port that is a setting, such as a brightness after a power cut, and `connection` for how well the object is reached, such as the strength of its signal. Such ports are listed under headings of their own. Left out for what the object is for. */
  readonly group?: PortGroup;
  /** `true` when it is worth recording. F1 finds how long it is kept from the value type. Otherwise, it is not recorded unless an administrator chooses so. Only for outputs. */
  readonly recording?: boolean;
}

export interface StreamDefinition {
  readonly portType: "stream";
  readonly valueType: ValueTypeReference;
  /** Display name, such as `Power-on level`. Without it, the Explorer makes a name from the ID of the port. */
  readonly name?: string;
  readonly description?: string;
  /** `setting` for a port that is a setting, such as a brightness after a power cut, and `connection` for how well the object is reached, such as the strength of its signal. Such ports are listed under headings of their own. Left out for what the object is for. */
  readonly group?: PortGroup;
}

/** A stream that an object takes. */
export interface StreamInputDefinition extends StreamDefinition {
  /** `true` when several can send to it at the same time, such as to a speaker that mixes. Its function in `onStreamInput` gets each of them as a stream of its own. Otherwise, a second sender gets `busy`. */
  readonly severalSenders?: boolean;
}

/** Every object already has the output `error`, so a type cannot define it. */
export type OutputDefinitions = { readonly [name: string]: StateDefinition | EventDefinition | StreamDefinition } & { readonly error?: never };

/** What others can ask an object for, or send to it. The value of a state is what was last asked for, and the output says how it is now. */
export type InputDefinitions = { readonly [name: string]: StateDefinition | StreamInputDefinition };

/** One of the named arguments of a call. */
export interface ArgumentDefinition {
  readonly valueType: ValueTypeReference;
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
  /** Names that begin with `f1` are reserved, such as `f1Timeout`. */
  readonly arguments?: { readonly [name: string]: ArgumentDefinition } & { readonly [name: `f1${string}`]: never };
  /** The value type of what the caller gets. Left out when there is nothing to get. */
  readonly result?: ValueTypeReference;
  /**
   * How much access to the object it needs: `change` when it changes what the object is, such as its name or what it does, and `administer` when it decides what others may do. F1 refuses it
   * for others, before you hear of it. Left out for an ordinary call, which needs `use`.
   */
  readonly accessLevel?: "use" | "change" | "administer";
  /** Means `accessLevel: "administer"`, as in plugins from before F1 had roles. */
  readonly forAdministrators?: boolean;
}

export type CallDefinitions = { readonly [name: string]: CallDefinition };

/** Something that an administrator can set on an object, such as how long a lamp takes to fade. */
export interface ConfigFieldDefinition {
  readonly valueType: ValueTypeReference;
  /** Used as long as nobody has set the field. A secret one cannot have it, since everybody can read a description. */
  readonly default?: unknown;
  /** What people call it. Without it, the Explorer makes a name from the name of the field. */
  readonly name?: string;
  readonly description?: string;
  /** For a password or an access token. Only you get the text, and others see only whether it is set. Only for `string@1`. */
  readonly secret?: boolean;
}

export type ConfigDefinitions = { readonly [name: string]: ConfigFieldDefinition };

/** The ports and the configuration of a single object, in the same form as those of a type. */
export interface ObjectDefinition {
  readonly inputs?: InputDefinitions;
  readonly outputs?: OutputDefinitions;
  readonly calls?: CallDefinitions;
  readonly config?: ConfigDefinitions;
}

export interface TypeDefinition extends ObjectDefinition {
  readonly name: TypeName;
  /** Display name, such as `{ one: "Lamp", several: "Lamps" }`. It can be changed without a new version. Without it, pages make a name from the ID. */
  readonly names?: { readonly one: string; readonly several?: string };
  /**
   * `true` when the objects are only there for F1 or the plugin to work, such as one that makes dashboards or holds the address of a server, and not something that the app is about. Lists leave them
   * out until the user asks for them. It can be changed without a new version.
   */
  readonly isSystem?: boolean;
  readonly description?: string;
}

/** The definition of a type, or only its name, in which case the editor cannot check its ports. */
export type TypeReference = TypeDefinition | string;

/** What a definition must also be, so that the default of each configuration field fits its value type. */
export type FittingDefaults<Defined> = Defined extends { readonly config: infer Fields }
  ? { readonly config: { readonly [Name in keyof Fields]: Fields[Name] extends { readonly secret: true } ? { readonly default?: never } : Fields[Name] extends { readonly valueType: infer Type } ? { readonly default?: ValueOf<Type> } : unknown } }
  : unknown;

/**
 * Describes a type of object. It only returns the definition, from which TypeScript knows the ports and
 * their values. Give it to `announce`, which sends it to F1 the first time it is used.
 */
export function defineType<const Type extends TypeDefinition>(type: Type & FittingDefaults<Type>): Type {
  return type;
}

/** Does the same for a value type, which can then be the `valueType` of a port. */
export function defineValueType<const Type extends ValueTypeDefinition>(valueType: Type): Type {
  return valueType;
}

export interface State<Value> {
  value?: Value;
  /** Milliseconds since 1970 in UTC, when the value was measured. */
  ts?: number;
  /** Set for a state that changes very often. Its value is sent only while somebody subscribes to it. */
  onDemand?: boolean;
}

type AllOf<Union> = (Union extends unknown ? (member: Union) => void : never) extends (member: infer All) => void ? All : never;
type InputsOf<Defined> = Defined extends { readonly inputs: infer Inputs } ? Inputs : {};
type CallsOf<Defined> = Defined extends { readonly calls: infer Calls } ? Calls : {};
type ConfigOf<Defined> = Defined extends { readonly config: infer Fields } ? Fields : {};
type OutputsOf<Defined> = Defined extends { readonly outputs: infer Outputs } ? Outputs : {};

/** What the types of an object and its own definition describe together. */
type KnownInputs<Types extends readonly TypeReference[], Own> = AllOf<InputsOf<Types[number]>> & InputsOf<Own>;
type KnownCalls<Types extends readonly TypeReference[], Own> = AllOf<CallsOf<Types[number]>> & CallsOf<Own>;
type KnownConfig<Types extends readonly TypeReference[], Own> = AllOf<ConfigOf<Types[number]>> & ConfigOf<Own>;
type KnownOutputs<Types extends readonly TypeReference[], Own> = AllOf<OutputsOf<Types[number]>> & OutputsOf<Own>;
type NamesOf<Outputs, PortType> = {
  [Name in keyof Outputs]: Outputs[Name] extends { readonly portType: PortType } ? Name : never;
}[keyof Outputs];

/** `More` for an object that has a type given only by its name, since nobody knows what else it has. */
type IfOpen<Types extends readonly TypeReference[], More, Otherwise> = [Extract<Types[number], string>] extends [never] ? Otherwise : More;

type Port<Outputs, Name extends keyof Outputs> = Outputs[Name] extends { readonly valueType: infer Type } ? ValueOf<Type> : undefined;

/** Carries out what somebody has asked an input for. If it takes a while, it returns a promise. */
export type InputListener<Value> = (value: Value) => unknown;

/**
 * The functions that can be given to `announce`, one for each input that the object has. When nobody knows
 * what an input accepts, its value is `never`, so that the author has to say what to expect: `(value: unknown) => ...`.
 */
export type InputListeners<Types extends readonly TypeReference[], Own> = {
  [Name in NamesOf<KnownInputs<Types, Own>, "state">]?: InputListener<Port<KnownInputs<Types, Own>, Name>>;
} & IfOpen<Types, { [name: string]: InputListener<never> }, unknown>;

/** The functions that can be given to `announce`, one for each stream input that the object has. */
export type StreamInputListeners<Types extends readonly TypeReference[], Own> = {
  [Name in NamesOf<KnownInputs<Types, Own>, "stream">]?: (stream: IncomingStream) => unknown;
} & IfOpen<Types, { [name: string]: (stream: IncomingStream) => unknown }, unknown>;

/** The same for its stream outputs. */
export type StreamOutputListeners<Types extends readonly TypeReference[], Own> = {
  [Name in NamesOf<KnownOutputs<Types, Own>, "stream">]?: (stream: OutgoingStream) => unknown;
} & IfOpen<Types, { [name: string]: (stream: OutgoingStream) => unknown }, unknown>;

/** What the owner can do with its inputs: correct one with a value, remove one with `null`, and return it with `{}`. */
export type ChangedInputs<Types extends readonly TypeReference[], Own> = {
  [Name in keyof KnownInputs<Types, Own>]?: { value?: Port<KnownInputs<Types, Own>, Name> } | null;
} & IfOpen<Types, { [name: string]: { value?: unknown } | null }, unknown>;

/** What the function of a call is given. */
type GivenArguments<Call> = (Call extends { readonly arguments: infer Described }
  ? {
      -readonly [Name in keyof Described as Described[Name] extends { readonly optional: true } ? never : Name]: Port<Described, Name>;
    } & { -readonly [Name in keyof Described as Described[Name] extends { readonly optional: true } ? Name : never]?: Port<Described, Name> }
  : {}) & {
  /** How long the caller waits for the result, in milliseconds. Without it, there is no limit. */
  f1Timeout?: number;
};

/** What the function of a call returns. Nothing comes of it when the description has no result. */
type ResultOf<Call> = Call extends { readonly result: infer Type } ? ValueOf<Type> | Promise<ValueOf<Type>> : unknown;

/** Which client has made a call. F1 has checked its name, so an owner can refuse some. For a call that a link has made, it is the owner of the link. */
export interface AskedBy {
  readonly from: string;
}

/**
 * The functions that can be given to `announce`, one for each call that the object has. When nobody knows the
 * arguments of a call, the author has to say what to expect: `({ times }: { times: number }) => ...`.
 */
export type CallListeners<Types extends readonly TypeReference[], Own> = {
  [Name in keyof KnownCalls<Types, Own>]?: (given: GivenArguments<KnownCalls<Types, Own>[Name]>, asked: AskedBy) => ResultOf<KnownCalls<Types, Own>[Name]>;
} & IfOpen<Types, { [name: string]: (given: never, asked: AskedBy) => unknown }, unknown>;

type ConfigValues<Fields> = {
  -readonly [Name in keyof Fields as Fields[Name] extends { readonly default: {} } ? Name : never]: Port<Fields, Name>;
} & { -readonly [Name in keyof Fields as Fields[Name] extends { readonly default: {} } ? never : Name]?: Port<Fields, Name> };

/** The configuration of an object. A field without a default is missing as long as nobody has set it. */
export type Configuration<Types extends readonly TypeReference[], Own> = ConfigValues<KnownConfig<Types, Own>> & IfOpen<Types, { [name: string]: unknown }, unknown>;

/** What the owner can do with its calls: remove one with `null`, and return it with `{}`. */
export type ChangedCalls<Types extends readonly TypeReference[], Own> = {
  [Name in keyof KnownCalls<Types, Own>]?: {} | null;
} & IfOpen<Types, { [name: string]: {} | null }, unknown>;

/** The outputs that can be given to `announce`. */
export type AnnouncedOutputs<Types extends readonly TypeReference[], Own> = {
  [Name in NamesOf<KnownOutputs<Types, Own>, "state">]?: State<Port<KnownOutputs<Types, Own>, Name>>;
} & { error?: State<string[]> } & IfOpen<Types, { [name: string]: State<unknown> }, unknown>;

/** The outputs that can be given to `patch`. `null` removes one, or its value. */
export type ChangedOutputs<Types extends readonly TypeReference[], Own> = {
  [Name in NamesOf<KnownOutputs<Types, Own>, "state">]?: Removable<State<Port<KnownOutputs<Types, Own>, Name>>> | null;
} & { error?: State<string[]> } & IfOpen<Types, { [name: string]: Removable<State<unknown>> | null }, unknown>;

export type OutputName<Types extends readonly TypeReference[], Own> =
  | (NamesOf<KnownOutputs<Types, Own>, "state" | "event"> & string)
  | IfOpen<Types, string, never>;

export type EventName<Types extends readonly TypeReference[], Own> = (NamesOf<KnownOutputs<Types, Own>, "event"> & string) | IfOpen<Types, string, never>;

/** The data that an event carries, as the arguments after its name. */
export type EventData<Types extends readonly TypeReference[], Own, Name> = Name extends keyof KnownOutputs<Types, Own>
  ? KnownOutputs<Types, Own>[Name] extends { readonly valueType: infer Type }
    ? [data: ValueOf<Type>]
    : []
  : [data?: unknown];
