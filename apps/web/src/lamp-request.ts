/** What this page has asked a lamp for. */
export interface LampRequest {
  on: boolean;
  /** The timestamp that the errors of the lamp had at that moment, to recognise a new one. */
  errorBefore?: number;
}

/** What the lamp reports, as far as it matters here. */
export interface LampReport {
  on?: { value?: unknown };
  error?: { value?: unknown[]; ts?: number };
}

/** Whether the lamp has neither reported what it was asked for, nor that something is wrong. */
export function isUnderWay({ on: asked, errorBefore }: LampRequest, { on, error }: LampReport): boolean {
  const hasNewError = (error?.value ?? []).length > 0 && error?.ts !== errorBefore;
  return !hasNewError && on?.value !== asked;
}

/** Tells the user that something is on its way. */
export function progressOf({ on }: LampRequest): string {
  return on ? "Turning on …" : "Turning off …";
}
