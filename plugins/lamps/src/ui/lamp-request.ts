/** What a user can ask a lamp for. The brightness is from 0 to 100 %. */
export type Wish = { on: boolean; brightness?: undefined } | { brightness: number; on?: undefined };

/** What this page has asked a lamp for. */
export type LampRequest = Wish & {
  /** The timestamp that the errors of the lamp had at that moment, to recognise a new one. */
  errorBefore?: number;
  /** Milliseconds since 1970. */
  askedAt: number;
};

/** What the lamp reports, as far as it matters here. */
export interface LampReport {
  on?: { value?: unknown };
  brightness?: { value?: unknown };
  error?: { value?: unknown[]; ts?: number };
}

/** How long the page waits for the lamp, in milliseconds. After that, what the lamp reports is all there is to say. */
export const longestWait = 10_000;

/** How far from what was asked for a lamp can be, in %. Each kind of lamp has its own steps. */
const allowedDifference = 1;

/** Whether the lamp can still be expected to do what it was asked for. It has not reported it, and not that something is wrong. */
export function isUnderWay(request: LampRequest, report: LampReport, now: number): boolean {
  if (now - request.askedAt >= longestWait) return false;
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
export function progressOf({ on, brightness }: Wish): string {
  if (brightness) return `Changing to ${brightness} % …`;
  return on ? "Turning on …" : "Turning off …";
}
