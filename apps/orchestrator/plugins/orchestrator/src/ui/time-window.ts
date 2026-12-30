/* The period that the time line shows, and where a moment is in it. */

/** In milliseconds. */
export interface TimeWindow {
  readonly from: number;
  readonly to: number;
}

const shortest = 1000;
const longest = 31 * 24 * 60 * 60 * 1000;

/** Makes the period shorter or longer around a place in it, from 0 at the left to 1 at the right. A factor of 2 shows twice as much. */
export function zoomed({ from, to }: TimeWindow, factor: number, place = 0.5): TimeWindow {
  const length = Math.min(longest, Math.max(shortest, (to - from) * factor));
  const start = from + (to - from - length) * place;
  return { from: start, to: start + length };
}

/** Moves by a part of its length, where 1 is all of it. */
export function moved({ from, to }: TimeWindow, part: number): TimeWindow {
  const by = (to - from) * part;
  return { from: from + by, to: to + by };
}

/** The same length, and ends a little after the moment. */
export const endingAt = ({ from, to }: TimeWindow, moment: number): TimeWindow => moved({ from: moment - (to - from), to: moment }, 0.05);

/** The same length, with the moment in the middle, unless it is seen already. */
export const showing = (window: TimeWindow, moment: number): TimeWindow => (moment >= window.from && moment <= window.to ? window : { from: moment - (window.to - window.from) / 2, to: moment + (window.to - window.from) / 2 });

const [second, minute, hour] = [1000, 60_000, 3_600_000];
const steps = [second, 2 * second, 5 * second, 10 * second, 30 * second, minute, 2 * minute, 5 * minute, 10 * minute, 30 * minute, hour, 3 * hour, 6 * hour, 12 * hour, 24 * hour, 7 * 24 * hour];

/** Moments for the marks above the time line, at most as many as asked for, at whole minutes and hours of the reader. */
export function ticksIn({ from, to }: TimeWindow, most: number): number[] {
  const step = steps.find((each) => (to - from) / each <= most) ?? steps.at(-1)!;
  const offset = new Date(from).getTimezoneOffset() * minute;
  const ticks: number[] = [];
  for (let tick = Math.ceil((from - offset) / step) * step + offset; tick <= to; tick += step) ticks.push(tick);
  return ticks;
}
