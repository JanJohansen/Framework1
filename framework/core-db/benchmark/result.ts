/** For times, `almostAll` is what 99% stay within. For speeds, 99% are at least as fast. */
export interface Numbers {
  median: number;
  almostAll: number;
  slowest: number;
}

export interface Measurement {
  name: string;
  /** A time is best when it is low, and a speed when it is high. */
  unit: "ms" | "changes per second";
  target: number;
  numbers: Numbers;
}

export interface Result {
  date: string;
  commit: string;
  /** Never the name of the computer, since the results are shared. */
  computer: { processor: string; memory: string; system: string };
  measurements: Measurement[];
}

/** From the times of single operations, in any order. */
export function summarise(times: number[]): Numbers {
  const sorted = times.toSorted((first, second) => first - second);
  const within = (share: number) => sorted[Math.ceil(sorted.length * share) - 1]!;
  return { median: within(0.5), almostAll: within(0.99), slowest: within(1) };
}

export function isMissed({ unit, target }: Measurement, number: number): boolean {
  return unit === "ms" ? number > target : number < target;
}

/** The result as a section of a Markdown file. Numbers that miss the target are bold. */
export function writeResult({ date, commit, computer, measurements }: Result): string {
  const rows = measurements.map((measurement) => {
    const { name, unit, target, numbers } = measurement;
    const cells = [numbers.median, numbers.almostAll, numbers.slowest].map((number) => {
      return isMissed(measurement, number) ? `**${readable(number)}**` : readable(number);
    });
    return `| ${[`${name}, ${unit}`, `${unit === "ms" ? "At most" : "At least"} ${readable(target)}`, ...cells].join(" | ")} |`;
  });
  return [
    `## ${date}, commit ${commit}`,
    "",
    `${computer.processor}, ${computer.memory} of memory. ${computer.system}.`,
    "",
    "| | Target | Median | 99% | Slowest |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}

/** Two digits that matter are enough to compare with. */
function readable(number: number): string {
  return number.toLocaleString("en-US", number < 100 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 0 });
}
