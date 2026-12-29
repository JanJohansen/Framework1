/** A length of time, from the first moment and up to the last, which is not in it. */
export interface Period {
  readonly from: number;
  readonly to: number;
}

/** What is left of the periods when others are taken away. Both are in the order of time and do not overlap. */
export function without(periods: readonly Period[], taken: readonly Period[]): Period[] {
  return periods.flatMap(({ from, to }) => {
    const left: Period[] = [];
    for (const other of taken) {
      if (other.to <= from) continue;
      if (other.from >= to) break;
      if (other.from > from) left.push({ from, to: other.from });
      from = other.to;
    }
    if (from < to) left.push({ from, to });
    return left;
  });
}

/** The parts of the periods that are within one period. */
export function within(periods: readonly Period[], { from, to }: Period): Period[] {
  return periods.map((period) => ({ from: Math.max(period.from, from), to: Math.min(period.to, to) })).filter((period) => period.from < period.to);
}
