/** The names of the types of what the plugin always has. The page finds the flows by them, and the server says what the types contain. */
export const flowTypes = { flow: "flow.flow@1", engine: "flow.engine@1", scriptType: "flow.script-type@1" } as const;

/** The object that makes new flows. */
export const engineId = "flow/engine";
