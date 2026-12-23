export type ErrorCode =
  | "not-found"
  | "offline"
  | "not-allowed"
  | "invalid"
  | "conflict"
  | "not-linked"
  | "failed"
  | "result-unknown"
  | "timeout"
  | "busy"
  | "no-format"
  | "too-large";

export interface ErrorData {
  code: ErrorCode;
  message: string;
}

/** Something that F1 could not do or did not allow, such as a refused message. A program reacts to `code`, and a person reads `message`. */
export class F1Error extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "F1Error";
    this.code = code;
  }
}
