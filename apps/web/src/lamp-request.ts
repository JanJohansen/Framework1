/** What a user can ask a lamp for. The brightness is from 0 to 100 %. */
export type Wish = { on: boolean; brightness?: undefined } | { brightness: number; on?: undefined };

/** What this page has asked a lamp for. */
export type LampRequest = Wish & {
  /** The timestamp that the errors of the lamp had at that moment, to recognise a new one. */
  errorBefore?: number;
};

/** What the lamp reports, as far as it matters here. */
export interface LampReport {
  on?: { value?: unknown };
  brightness?: { value?: unknown };
  error?: { value?: unknown[]; ts?: number };
}

/** How far from what was asked for a lamp can be, in %. Each kind of lamp has its own steps. */
const allowedDifference = 1;

/** Whether the lamp has neither reported what it was asked for, nor that something is wrong. */
export function isUnderWay(request: LampRequest, report: LampReport): boolean {
  const { error } = report;
  const hasNewError = (error?.value ?? []).length > 0 && error?.ts !== request.errorBefore;
  return !hasNewError && !isFulfilled(request, report);
}

function isFulfilled({ on: asked, brightness: percent }: LampRequest, { on, brightness }: LampReport): boolean {
  if (percent === undefined) return on?.value === asked;
  // A lamp that is off does not have to say how bright it is.
  if (percent === 0) return on?.value === false;
  return on?.value === true && typeof brightness?.value === "number" && Math.abs(brightness.value - percent) <= allowedDifference;
}

/** Tells the user that something is on its way. */
export function progressOf({ on, brightness }: LampRequest): string {
  if (brightness) return `Changing to ${brightness} % …`;
  return on ? "Turning on …" : "Turning off …";
}
