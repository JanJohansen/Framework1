import { callIn, F1Error, isRecord, isReservedName, outputIn, parseAddress, type ClientMessage, type ErrorCode, type Hello } from "@f1/protocol";

const notBuilt = ["open"];
/** What an owner can say about a call. Everything else is decided by the hub, or means that the owner has failed. */
const errorsFromOwner: readonly unknown[] = ["failed", "invalid", "not-found"] satisfies ErrorCode[];

/** Checks that a message from a client has the right form. Fields that nobody knows are ignored. */
export function readMessage(message: unknown): ClientMessage {
  if (!isRecord(message) || typeof message.op !== "string") throw invalid("A message must be an object with an op");
  const { op, request, address, data, history } = message;
  if (notBuilt.includes(op)) throw invalid(`"${op}" is not built yet`);
  if (request !== undefined && typeof request !== "number") throw invalid("request must be a number");
  if (op === "hello") return readHello(message);
  if (op === "reply") return readReply(message);
  if (op === "ping") {
    if (request === undefined) throw invalid('"ping" must have a request number');
    return { op, request };
  }

  if (typeof address !== "string") throw invalid(`"${op}" must have an address`);
  switch (op) {
    case "get":
    case "subscribe":
      if (request === undefined) throw invalid(`"${op}" must have a request number`);
      if (history !== undefined) throw invalid("history is not built yet");
      return { op, request, address };
    case "unsubscribe":
      return { op, address };
    case "set":
    case "patch":
      if (parseAddress(address).path.length > 0) throw invalid(`"${op}" must have the ID of an object as its address`);
      if (data === undefined) throw invalid(`"${op}" must have data`);
      return { op, request, address, data };
    case "call":
      return readCall(address, request, data);
    case "emit":
      return readEmit(address, request, message);
    default:
      throw invalid(`"${op}" is not something a client can ask for`);
  }
}

function readHello({ protocol, name, ...others }: Record<string, unknown>): ClientMessage {
  if (!Array.isArray(protocol) || !protocol.every((version) => typeof version === "number")) {
    throw invalid("hello must have a list of protocol versions");
  }
  if (typeof name !== "string" || !/^[^/:]+$/.test(name)) {
    throw invalid("hello must have a name without slashes and colons");
  }
  if (isReservedName(name)) throw invalid(`The name "${name}" is used by Framework1 itself`);
  const hello: Hello = { op: "hello", protocol, name };
  for (const field of ["description", "secret", "code", "adminCode"] as const) {
    const text = others[field];
    if (text === undefined) continue;
    if (typeof text !== "string") throw invalid(`"${field}" in hello must be a text`);
    hello[field] = text;
  }
  return hello;
}

function readEmit(address: string, request: number | undefined, { data, ts, age }: Record<string, unknown>): ClientMessage {
  const { path } = parseAddress(address);
  if (path.length !== 2 || outputIn(path) === undefined) throw invalid('"emit" must have the address of an output');
  if (age !== undefined) throw invalid('"age" is not built yet');
  if (ts !== undefined && typeof ts !== "number") throw invalid("ts must be a number");
  return { op: "emit", request, address, data, ts };
}

function readCall(address: string, request: number | undefined, data: unknown): ClientMessage {
  if (request === undefined) throw invalid('"call" must have a request number');
  if (callIn(parseAddress(address).path) === undefined) throw invalid('"call" must have the address of a call, such as "hue/lamp-3:calls.blink"');
  if (data !== undefined && !isRecord(data)) throw invalid('The data of a "call" must be an object with the arguments by their names');
  return { op: "call", request, address, data: data ?? {} };
}

function readReply({ request, data, error }: Record<string, unknown>): ClientMessage {
  if (typeof request !== "number") throw invalid('"reply" must have a request number');
  if (error === undefined) return { op: "reply", request, data };
  if (!isRecord(error)) throw invalid('The error in a "reply" must be an object');
  const code = errorsFromOwner.includes(error.code) ? (error.code as ErrorCode) : "failed";
  return { op: "reply", request, error: { code, message: String(error.message) } };
}

function invalid(message: string): F1Error {
  return new F1Error("invalid", message);
}
