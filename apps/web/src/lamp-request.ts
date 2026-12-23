/** What this page has asked a lamp for. */
export interface LampRequest {
  on: boolean;
}

/** What the lamp reports, as far as it matters here. */
export interface LampReport {
  on?: { value?: unknown };
}

/** Whether the lamp has not reported yet what it was asked for. */
export function isUnderWay(request: LampRequest, { on }: LampReport): boolean {
  return on?.value !== request.on;
}

/** Tells the user that something is on its way. */
export function progressOf({ on }: LampRequest): string {
  return on ? "Turning on …" : "Turning off …";
}
