/** What administrators have chosen for an object or a type: whether `all` its outputs are recorded, or one of them, such as `outputs.on`. */
export type RecordingChoices = Readonly<Record<string, boolean>>;

/** Whether an output is recorded, and who has decided it. */
export interface RecordingDecision {
  readonly isRecorded: boolean;
  /** Where the choice was made: for the output, for the whole object or for one of its types. Or it is only suggested by the plugin, and with `nobody` it is not even that. */
  readonly by: "output" | "object" | "type" | "plugin" | "nobody";
  /** The name of the type, such as `light@1`, when it was made there. */
  readonly type?: string;
}

/** Everything that says something about whether an output is recorded. */
export interface RecordingSources {
  readonly ofObject: RecordingChoices | undefined;
  /** In the order in which the object has its types. */
  readonly ofTypes: readonly { readonly type: string; readonly choices: RecordingChoices | undefined }[];
  readonly suggested: boolean | undefined;
}

/**
 * The rule for what is recorded, which the Core DB follows and the pages explain. The most specific choice counts: for the output, for the
 * object, for one of its types, and at last what the plugin suggests. In a type, a choice for the output comes before the one for all.
 */
export function recordingDecision(output: string, { ofObject, ofTypes, suggested }: RecordingSources): RecordingDecision {
  const port = `outputs.${output}`;
  if (ofObject?.[port] !== undefined) return { isRecorded: ofObject[port], by: "output" };
  if (ofObject?.all !== undefined) return { isRecorded: ofObject.all, by: "object" };
  for (const key of [port, "all"]) {
    const found = ofTypes.find(({ choices }) => choices?.[key] !== undefined);
    if (found) return { isRecorded: found.choices![key]!, by: "type", type: found.type };
  }
  return suggested === undefined ? { isRecorded: false, by: "nobody" } : { isRecorded: suggested, by: "plugin" };
}
